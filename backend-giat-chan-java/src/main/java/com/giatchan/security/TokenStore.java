package com.giatchan.security;

import org.springframework.stereotype.Component;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class TokenStore {
    public record SessionUser(Long id, String name, String phone, String role) {}

    private final Map<String, SessionUser> sessions = new ConcurrentHashMap<>();

    public String createSession(Long id, String name, String phone, String role) {
        String token = UUID.randomUUID().toString();
        sessions.put(token, new SessionUser(id, name, phone, role.toUpperCase()));
        return token;
    }

    public SessionUser getSession(String token) {
        return token != null ? sessions.get(token) : null;
    }

    public void removeSession(String token) {
        if (token != null) sessions.remove(token);
    }
}