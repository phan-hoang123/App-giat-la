package com.giatchan.security;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimiter {

    private static final int MAX_BUCKETS = 5000;

    private static class Bucket {
        final long windowStartMs;
        final AtomicInteger count = new AtomicInteger(0);

        Bucket(long windowStartMs) {
            this.windowStartMs = windowStartMs;
        }
    }

    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    /**
     * Kiem tra gioi han so luong request theo khoa (IP + loai endpoint) trong khung thoi gian windowMs.
     * Tra ve true neu duoc phep, false neu vuot nguong.
     */
    public boolean allow(String key, int maxRequests, long windowMs) {
        long now = System.currentTimeMillis();

        if (buckets.size() > MAX_BUCKETS) {
            buckets.entrySet().removeIf(e -> now - e.getValue().windowStartMs > windowMs * 2);
        }

        Bucket bucket = buckets.compute(key, (k, existing) -> {
            if (existing == null || now - existing.windowStartMs >= windowMs) {
                return new Bucket(now);
            }
            return existing;
        });

        return bucket.count.incrementAndGet() <= maxRequests;
    }
}
