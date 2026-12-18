package com.giatchan.security;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Quan ly phien dang nhap 2 tang (L1 RAM Cache + L2 MySQL `user_sessions`):
 * - Tuyet doi KHONG luu raw Bearer Token trong DB hay RAM key; chi luu ma bam SHA-256 (64 hex chars).
 * - Dam bao Server khoi dong lai khong lam vang phien dang nhap, dong thoi thu hoi tuc thi tren ca 2 tang.
 */
@Component
@SuppressWarnings("null")
public class TokenStore {

    private static final Logger log = LoggerFactory.getLogger(TokenStore.class);
    private static final long SESSION_TTL_MS = 24L * 60 * 60 * 1000;
    private static final int MAX_ACTIVE_SESSIONS = 2000;
    private static final int MAX_SESSIONS_PER_USER = 5;

    public record SessionUser(Long id, String name, String phone, String role, long expiresAt) {}

    // Key la SHA-256(rawToken), khong phai rawToken
    private final Map<String, SessionUser> sessions = new ConcurrentHashMap<>();
    private final SecureRandom secureRandom = new SecureRandom();
    private final JdbcTemplate jdbcTemplate;
    private volatile boolean dbEnabled = false;

    public TokenStore() {
        this.jdbcTemplate = null;
    }

    @Autowired
    public TokenStore(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void initSchema() {
        if (jdbcTemplate == null) return;
        try {
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS user_sessions (" +
                    "  token_hash CHAR(64) NOT NULL," +
                    "  user_id BIGINT NOT NULL," +
                    "  user_name VARCHAR(100) NOT NULL," +
                    "  user_phone VARCHAR(25) NOT NULL," +
                    "  user_role VARCHAR(20) NOT NULL," +
                    "  expires_at BIGINT NOT NULL," +
                    "  created_at DATETIME DEFAULT CURRENT_TIMESTAMP," +
                    "  PRIMARY KEY (token_hash)," +
                    "  INDEX idx_sessions_user_id (user_id)," +
                    "  INDEX idx_sessions_phone (user_phone)," +
                    "  INDEX idx_sessions_expires (expires_at)" +
                    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            );
            jdbcTemplate.update("DELETE FROM user_sessions WHERE expires_at < ?", System.currentTimeMillis());
            dbEnabled = true;
        } catch (Exception ex) {
            dbEnabled = false;
            log.warn("TokenStore fallback to in-memory mode (DB session table init skipped): {}", ex.getClass().getSimpleName());
        }
    }

    public static String sha256Hex(String rawToken) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public String createSession(Long id, String name, String phone, String role) {
        purgeExpired();

        // Gioi han toi da so thiet bi dang nhap dong thoi tren moi tai khoan
        if (id != null) {
            enforcePerUserSessionLimit(id);
        }

        if (sessions.size() >= MAX_ACTIVE_SESSIONS) {
            sessions.entrySet().stream()
                    .min(Comparator.comparingLong(e -> e.getValue().expiresAt()))
                    .ifPresent(oldest -> sessions.remove(oldest.getKey()));
        }

        byte[] randomBytes = new byte[32];
        secureRandom.nextBytes(randomBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        String tokenHash = sha256Hex(rawToken);

        String safeName = name != null ? name.trim() : "Nhân sự";
        String safePhone = phone != null ? phone.trim() : "";
        String normalizedRole = role != null && "ADMIN".equalsIgnoreCase(role.trim()) ? "ADMIN" : "STAFF";
        long expiresAt = System.currentTimeMillis() + SESSION_TTL_MS;

        SessionUser sessionUser = new SessionUser(id, safeName, safePhone, normalizedRole, expiresAt);
        sessions.put(tokenHash, sessionUser);

        if (dbEnabled && jdbcTemplate != null && id != null) {
            try {
                jdbcTemplate.update(
                        "INSERT INTO user_sessions (token_hash, user_id, user_name, user_phone, user_role, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
                        tokenHash, id, safeName, safePhone, normalizedRole, expiresAt
                );
            } catch (Exception ex) {
                log.warn("Failed to persist session to MySQL (kept in L1 cache): {}", ex.getClass().getSimpleName());
            }
        }
        return rawToken;
    }

    public SessionUser getSession(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 128) return null;
        String tokenHash = sha256Hex(rawToken.trim());
        long now = System.currentTimeMillis();

        SessionUser cached = sessions.get(tokenHash);
        if (cached != null) {
            if (now > cached.expiresAt()) {
                sessions.remove(tokenHash);
                deleteDbSessionByHash(tokenHash);
                return null;
            }
            return cached;
        }

        if (dbEnabled && jdbcTemplate != null) {
            try {
                List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                        "SELECT user_id, user_name, user_phone, user_role, expires_at FROM user_sessions WHERE token_hash = ?",
                        tokenHash
                );
                if (!rows.isEmpty()) {
                    Map<String, Object> r = rows.get(0);
                    long exp = (r.get("expires_at") instanceof Number n) ? n.longValue() : 0L;
                    if (now > exp) {
                        deleteDbSessionByHash(tokenHash);
                        return null;
                    }
                    Long uid = (r.get("user_id") instanceof Number n) ? n.longValue() : null;
                    String uName = String.valueOf(r.getOrDefault("user_name", "Nhân sự"));
                    String uPhone = String.valueOf(r.getOrDefault("user_phone", ""));
                    String rawRole = String.valueOf(r.getOrDefault("user_role", "STAFF")).trim();
                    String uRole = "ADMIN".equalsIgnoreCase(rawRole) ? "ADMIN" : "STAFF";

                    SessionUser restored = new SessionUser(uid, uName, uPhone, uRole, exp);
                    sessions.put(tokenHash, restored);
                    return restored;
                }
            } catch (Exception ex) {
                log.warn("Failed to query session from MySQL: {}", ex.getClass().getSimpleName());
            }
        }
        return null;
    }

    public void removeSession(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) return;
        String tokenHash = sha256Hex(rawToken.trim());
        sessions.remove(tokenHash);
        deleteDbSessionByHash(tokenHash);
    }

    public void revokeSessionsByUserId(Long userId) {
        if (userId == null) return;
        sessions.entrySet().removeIf(e -> Objects.equals(e.getValue().id(), userId));
        if (dbEnabled && jdbcTemplate != null) {
            try {
                jdbcTemplate.update("DELETE FROM user_sessions WHERE user_id = ?", userId);
            } catch (Exception ignored) {
            }
        }
    }

    public void revokeSessionsByPhone(String phone) {
        if (phone == null || phone.isBlank()) return;
        String clean = phone.trim();
        sessions.entrySet().removeIf(e -> clean.equals(e.getValue().phone()));
        if (dbEnabled && jdbcTemplate != null) {
            try {
                jdbcTemplate.update("DELETE FROM user_sessions WHERE user_phone = ?", clean);
            } catch (Exception ignored) {
            }
        }
    }

    public boolean containsRawKeyInMemoryForTest(String rawKey) {
        return sessions.containsKey(rawKey);
    }

    private void enforcePerUserSessionLimit(Long userId) {
        List<Map.Entry<String, SessionUser>> userEntries = sessions.entrySet().stream()
                .filter(e -> Objects.equals(e.getValue().id(), userId))
                .sorted(Comparator.comparingLong(e -> e.getValue().expiresAt()))
                .toList();
        int overflow = userEntries.size() - (MAX_SESSIONS_PER_USER - 1);
        for (int i = 0; i < overflow; i++) {
            String oldHash = userEntries.get(i).getKey();
            sessions.remove(oldHash);
            deleteDbSessionByHash(oldHash);
        }

        if (dbEnabled && jdbcTemplate != null) {
            try {
                List<String> dbHashes = jdbcTemplate.queryForList(
                        "SELECT token_hash FROM user_sessions WHERE user_id = ? ORDER BY expires_at ASC",
                        String.class,
                        userId
                );
                int dbOverflow = dbHashes.size() - (MAX_SESSIONS_PER_USER - 1);
                for (int i = 0; i < dbOverflow; i++) {
                    deleteDbSessionByHash(dbHashes.get(i));
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void deleteDbSessionByHash(String tokenHash) {
        if (dbEnabled && jdbcTemplate != null) {
            try {
                jdbcTemplate.update("DELETE FROM user_sessions WHERE token_hash = ?", tokenHash);
            } catch (Exception ignored) {
            }
        }
    }

    private void purgeExpired() {
        long now = System.currentTimeMillis();
        sessions.entrySet().removeIf(e -> now > e.getValue().expiresAt());
        if (dbEnabled && jdbcTemplate != null) {
            try {
                jdbcTemplate.update("DELETE FROM user_sessions WHERE expires_at < ?", now);
            } catch (Exception ignored) {
            }
        }
    }
}
