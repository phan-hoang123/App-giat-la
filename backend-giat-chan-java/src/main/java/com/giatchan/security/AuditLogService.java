package com.giatchan.security;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * He thong ghi Nhat ky Kiem toan Bao mat ben vung vao MySQL (`audit_logs`) & SLF4J (OWASP A09:2025).
 * Tu dong loc ky tu dieu khien chong Log Injection / CRLF Forgery va khong bao gio ghi mat khau hay token.
 */
@Component
@SuppressWarnings("null")
public class AuditLogService {

    private static final Logger auditLogger = LoggerFactory.getLogger("SECURITY_AUDIT");

    private final JdbcTemplate jdbcTemplate;
    private volatile boolean dbEnabled = false;

    public AuditLogService() {
        this.jdbcTemplate = null;
    }

    @Autowired
    public AuditLogService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void initSchema() {
        if (jdbcTemplate == null) return;
        try {
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS audit_logs (" +
                    "  id BIGINT NOT NULL AUTO_INCREMENT," +
                    "  action VARCHAR(60) NOT NULL," +
                    "  actor_id BIGINT DEFAULT NULL," +
                    "  actor_phone VARCHAR(25) DEFAULT NULL," +
                    "  actor_role VARCHAR(20) DEFAULT NULL," +
                    "  client_ip VARCHAR(64) DEFAULT NULL," +
                    "  target_ref VARCHAR(120) DEFAULT NULL," +
                    "  details VARCHAR(500) DEFAULT NULL," +
                    "  created_at DATETIME DEFAULT CURRENT_TIMESTAMP," +
                    "  PRIMARY KEY (id)," +
                    "  INDEX idx_audit_created (created_at)," +
                    "  INDEX idx_audit_action (action)" +
                    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            );
            dbEnabled = true;
        } catch (Exception ex) {
            dbEnabled = false;
            auditLogger.warn("AuditLogService running in console-only mode (DB table init skipped): {}", ex.getClass().getSimpleName());
        }
    }

    private String sanitizeField(String raw, int maxLen) {
        if (raw == null) return null;
        String clean = raw.replaceAll("[\\r\\n\\t\\u0000-\\u001F\\u007F]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (clean.isEmpty()) return null;
        return clean.length() > maxLen ? clean.substring(0, maxLen) : clean;
    }

    public void logEvent(
            String action,
            TokenStore.SessionUser actor,
            String clientIp,
            String targetRef,
            String details
    ) {
        Long actorId = actor != null ? actor.id() : null;
        String actorPhone = actor != null ? actor.phone() : null;
        String actorRole = actor != null ? actor.role() : null;
        logRaw(action, actorId, actorPhone, actorRole, clientIp, targetRef, details);
    }

    public void logRaw(
            String action,
            Long actorId,
            String actorPhone,
            String actorRole,
            String clientIp,
            String targetRef,
            String details
    ) {
        String safeAction = sanitizeField(action, 60);
        if (safeAction == null) safeAction = "UNKNOWN_EVENT";
        String safePhone = sanitizeField(actorPhone, 25);
        String safeRole = sanitizeField(actorRole, 20);
        String safeIp = sanitizeField(clientIp, 64);
        String safeTarget = sanitizeField(targetRef, 120);
        String safeDetails = sanitizeField(details, 500);

        auditLogger.info("[{}] actorId={} role={} ip={} target={} details={}",
                safeAction, actorId, safeRole, safeIp, safeTarget, safeDetails);

        if (dbEnabled && jdbcTemplate != null) {
            try {
                jdbcTemplate.update(
                        "INSERT INTO audit_logs (action, actor_id, actor_phone, actor_role, client_ip, target_ref, details) " +
                        "VALUES (?, ?, ?, ?, ?, ?, ?)",
                        safeAction, actorId, safePhone, safeRole, safeIp, safeTarget, safeDetails
                );
            } catch (Exception ex) {
                auditLogger.warn("Failed to persist audit_logs row: {}", ex.getClass().getSimpleName());
            }
        }
    }

    public Map<String, Object> queryLogs(int page, int size, String actionFilter) {
        int pageNum = Math.max(1, page);
        int pageSize = (size > 0 && size <= 100) ? size : 20;
        int offset = (pageNum - 1) * pageSize;

        if (jdbcTemplate == null) {
            return Map.of("content", List.of(), "page", pageNum, "size", pageSize, "totalItems", 0, "totalPages", 1);
        }

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        String cleanAction = sanitizeField(actionFilter, 60);
        if (cleanAction != null && !"ALL".equalsIgnoreCase(cleanAction)) {
            where.append(" AND action = ? ");
            params.add(cleanAction.toUpperCase());
        }

        String countSql = "SELECT COUNT(*) FROM audit_logs" + where.toString();
        Integer totalObj = jdbcTemplate.queryForObject(countSql, Integer.class, params.toArray());
        int total = totalObj != null ? totalObj : 0;

        List<Object> queryParams = new ArrayList<>(params);
        queryParams.add(pageSize);
        queryParams.add(offset);

        String selectSql = "SELECT id, action, actor_id, actor_phone, actor_role, client_ip, target_ref, details, created_at " +
                "FROM audit_logs" + where.toString() + " ORDER BY id DESC LIMIT ? OFFSET ?";
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(selectSql, queryParams.toArray());

        return Map.of(
                "content", rows,
                "page", pageNum,
                "size", pageSize,
                "totalItems", total,
                "totalPages", Math.max(1, (int) Math.ceil((double) total / pageSize))
        );
    }
}
