package com.giatchan.security;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Comparator;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class TokenStore {

    // Thoi han phien dang nhap: 24 gio
    private static final long SESSION_TTL_MS = 24L * 60 * 60 * 1000;
    private static final int MAX_ACTIVE_SESSIONS = 2000;

    public record SessionUser(Long id, String name, String phone, String role, long expiresAt) {}

    private final Map<String, SessionUser> sessions = new ConcurrentHashMap<>();
    private final SecureRandom secureRandom = new SecureRandom();

    public String createSession(Long id, String name, String phone, String role) {
        purgeExpired();
        if (sessions.size() >= MAX_ACTIVE_SESSIONS) {
            sessions.entrySet().stream()
                    .min(Comparator.comparingLong(e -> e.getValue().expiresAt()))
                    .ifPresent(oldest -> sessions.remove(oldest.getKey()));
        }

        byte[] randomBytes = new byte[32];
        secureRandom.nextBytes(randomBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);

        String normalizedRole = role != null ? role.trim().toUpperCase() : "STAFF";
        long expiresAt = System.currentTimeMillis() + SESSION_TTL_MS;
        sessions.put(token, new SessionUser(id, name, phone, normalizedRole, expiresAt));
        return token;
    }

    public SessionUser getSession(String token) {
        if (token == null || token.isBlank()) return null;
        SessionUser session = sessions.get(token);
        if (session == null) return null;

        if (System.currentTimeMillis() > session.expiresAt()) {
            sessions.remove(token);
            return null;
        }
        return session;
    }

    public void removeSession(String token) {
        if (token != null) {
            sessions.remove(token);
        }
    }

    public void revokeSessionsByUserId(Long userId) {
        if (userId == null) return;
        sessions.entrySet().removeIf(e -> Objects.equals(e.getValue().id(), userId));
    }

    public void revokeSessionsByPhone(String phone) {
        if (phone == null || phone.isBlank()) return;
        String clean = phone.trim();
        sessions.entrySet().removeIf(e -> clean.equals(e.getValue().phone()));
    }

    private void purgeExpired() {
        long now = System.currentTimeMillis();
        sessions.entrySet().removeIf(e -> now > e.getValue().expiresAt());
    }
}
