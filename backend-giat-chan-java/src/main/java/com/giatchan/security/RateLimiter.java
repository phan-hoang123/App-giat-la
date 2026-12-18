package com.giatchan.security;

import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimiter {

    private static final int MAX_BUCKETS = 5000;

    private static class Bucket {
        final long windowStartMs;
        final long windowDurationMs;
        final AtomicInteger count = new AtomicInteger(0);

        Bucket(long windowStartMs, long windowDurationMs) {
            this.windowStartMs = windowStartMs;
            this.windowDurationMs = windowDurationMs;
        }
    }

    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    /**
     * Kiem tra gioi han so luong request theo khoa (IP / Tai khoan + loai endpoint) trong khung thoi gian windowMs.
     * Co co che thu hoi bucket het han va gioi han cung MAX_BUCKETS chong tran RAM (Memory DoS).
     */
    public boolean allow(String key, int maxRequests, long windowMs) {
        long now = System.currentTimeMillis();

        if (buckets.size() >= MAX_BUCKETS) {
            buckets.entrySet().removeIf(e -> now - e.getValue().windowStartMs >= e.getValue().windowDurationMs);
            if (buckets.size() >= MAX_BUCKETS) {
                buckets.entrySet().stream()
                        .min(Comparator.comparingLong(e -> e.getValue().windowStartMs))
                        .ifPresent(oldest -> buckets.remove(oldest.getKey()));
            }
        }

        Bucket bucket = buckets.compute(key, (k, existing) -> {
            if (existing == null || now - existing.windowStartMs >= windowMs) {
                return new Bucket(now, windowMs);
            }
            return existing;
        });

        return bucket.count.incrementAndGet() <= maxRequests;
    }

    public void reset(String key) {
        if (key != null) {
            buckets.remove(key);
        }
    }
}
