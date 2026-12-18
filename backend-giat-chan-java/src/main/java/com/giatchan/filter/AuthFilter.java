package com.giatchan.filter;

import com.giatchan.security.AuditLogService;
import com.giatchan.security.RateLimiter;
import com.giatchan.security.TokenStore;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class AuthFilter extends OncePerRequestFilter {

    private static final Logger auditLog = LoggerFactory.getLogger("SECURITY_AUDIT");
    private static final Set<String> TRUSTED_PROXIES = Set.of("127.0.0.1", "0:0:0:0:0:0:0:1", "::1");

    private final TokenStore tokenStore;
    private final RateLimiter rateLimiter;
    private final AuditLogService auditLogService;
    private final Set<String> configuredOrigins;

    public AuthFilter(
            TokenStore tokenStore,
            RateLimiter rateLimiter,
            AuditLogService auditLogService,
            @Value("${ALLOWED_ORIGINS:http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://localhost:8081}") String allowedOriginsRaw
    ) {
        this.tokenStore = tokenStore;
        this.rateLimiter = rateLimiter;
        this.auditLogService = auditLogService;
        this.configuredOrigins = Arrays.stream(allowedOriginsRaw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty() && !"*".equals(s))
                .collect(Collectors.toSet());
    }

    /**
     * Chuan hoa URI de chong bypass bang dau //, trailing slash hoac matrix params (;param=1).
     */
    public static String normalizePath(String rawUri) {
        if (rawUri == null || rawUri.isEmpty()) return "/";
        String[] rawSegments = rawUri.split("/");
        StringBuilder sb = new StringBuilder();
        for (String seg : rawSegments) {
            if (seg.isEmpty()) continue;
            int semiIdx = seg.indexOf(';');
            String cleanSeg = semiIdx >= 0 ? seg.substring(0, semiIdx) : seg;
            if (cleanSeg.isEmpty()) continue;
            sb.append('/').append(cleanSeg);
        }
        return sb.length() == 0 ? "/" : sb.toString();
    }

    private boolean isAllowedOrigin(String origin) {
        if (origin == null || origin.isBlank()) return false;
        return configuredOrigins.contains(origin.trim());
    }

    private boolean isSecureRequest(HttpServletRequest request) {
        if (request.isSecure()) return true;
        String remoteAddr = request.getRemoteAddr() != null ? request.getRemoteAddr() : "";
        if (TRUSTED_PROXIES.contains(remoteAddr)) {
            String proto = request.getHeader("X-Forwarded-Proto");
            return proto != null && "https".equalsIgnoreCase(proto.trim());
        }
        return false;
    }

    private void applySecurityAndCorsHeaders(HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
        response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
        if (isSecureRequest(request)) {
            response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
        }

        String origin = request.getHeader("Origin");
        if (isAllowedOrigin(origin)) {
            response.setHeader("Access-Control-Allow-Origin", origin.trim());
            response.setHeader("Vary", "Origin");
            response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
            response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
            response.setHeader("Access-Control-Max-Age", "3600");
        }
    }

    /**
     * Chi tin X-Real-IP / X-Forwarded-For khi request di qua Nginx local (chong gia mao IP de vuot Rate Limit).
     */
    private String resolveClientIp(HttpServletRequest request) {
        String remoteAddr = request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
        if (TRUSTED_PROXIES.contains(remoteAddr)) {
            String realIp = request.getHeader("X-Real-IP");
            if (realIp != null && !realIp.isBlank()) {
                return realIp.trim();
            }
            String xff = request.getHeader("X-Forwarded-For");
            if (xff != null && !xff.isBlank()) {
                String[] parts = xff.split(",");
                return parts[parts.length - 1].trim();
            }
        }
        return remoteAddr;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        applySecurityAndCorsHeaders(request, response);

        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) {
            response.setStatus(HttpServletResponse.SC_NO_CONTENT);
            return;
        }

        String rawUri = request.getRequestURI();
        if (rawUri != null && (rawUri.contains("..") || rawUri.contains("\\"))) {
            sendJsonError(response, 400, "Đường dẫn yêu cầu không hợp lệ!");
            return;
        }

        String path = normalizePath(rawUri);
        String clientIp = resolveClientIp(request);

        // 1. Gioi han tan suat (Rate Limiting) chong Brute-force & Spam
        if ("POST".equalsIgnoreCase(method) && "/api/login".equals(path)) {
            if (!rateLimiter.allow("LOGIN:" + clientIp, 8, 5 * 60 * 1000L)) {
                auditLogService.logRaw("RATE_LIMIT_LOGIN", null, null, null, clientIp, path, "Exceeded 8 req / 5m");
                sendJsonError(response, 429, "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 5 phút!");
                return;
            }
            request.setAttribute("resolvedClientIp", clientIp);
            filterChain.doFilter(request, response);
            return;
        }

        if ("GET".equalsIgnoreCase(method) && ("/api/public/prices".equals(path) || "/api/public/summary".equals(path))) {
            if (!rateLimiter.allow("PRICES:" + clientIp, 60, 60 * 1000L)) {
                sendJsonError(response, 429, "Quá nhiều yêu cầu, vui lòng thử lại sau ít giây!");
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if ("POST".equalsIgnoreCase(method) && "/api/public/bookings".equals(path)) {
            if (!rateLimiter.allow("BOOKING:" + clientIp, 6, 10 * 60 * 1000L)) {
                sendJsonError(response, 429, "Hệ thống nhận thấy thao tác đặt lịch quá nhanh. Vui lòng thử lại sau ít phút hoặc gọi trực tiếp Hotline!");
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if ("GET".equalsIgnoreCase(method) && "/api/public/bookings/track".equals(path)) {
            if (!rateLimiter.allow("TRACK:" + clientIp, 20, 5 * 60 * 1000L)) {
                sendJsonError(response, 429, "Bạn đang tra cứu quá nhanh. Vui lòng đợi ít phút rồi thử lại!");
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        // Chan mac dinh: moi endpoint /api/... con lai bat buoc phai co Bearer Token hop le
        if (!"/error".equals(path) && !path.startsWith("/api/")) {
            sendJsonError(response, 404, "Không tìm thấy tài nguyên yêu cầu!");
            return;
        }
        if ("/error".equals(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        response.setHeader("Pragma", "no-cache");

        String authHeader = request.getHeader("Authorization");
        String token = (authHeader != null && authHeader.startsWith("Bearer "))
                ? authHeader.substring(7).trim()
                : null;

        TokenStore.SessionUser user = tokenStore.getSession(token);
        if (user == null) {
            auditLog.warn("[UNAUTHORIZED] 401 {} {} from IP={}", method, path, clientIp);
            sendJsonError(response, 401, "Chưa đăng nhập hoặc phiên đã hết hạn!");
            return;
        }

        // Danh sach API chi ADMIN moi duoc phep goi (Defense-in-Depth ngay tai Filter bien)
        boolean isAdminOnly =
                "DELETE".equalsIgnoreCase(method)
                || "/api/register".equals(path)
                || "/api/audit-logs".equals(path)
                || ("PUT".equalsIgnoreCase(method) && path.matches("^/api/orders/\\d+$"))
                || ("PUT".equalsIgnoreCase(method) && path.matches("^/api/orders/\\d+/status$"))
                || ("POST".equalsIgnoreCase(method) && "/api/transactions".equals(path))
                || ("PUT".equalsIgnoreCase(method) && "/api/prices".equals(path))
                || ("POST".equalsIgnoreCase(method) && "/api/staff".equals(path))
                || ("PUT".equalsIgnoreCase(method) && path.matches("^/api/staff/\\d+/toggle$"))
                || ("PUT".equalsIgnoreCase(method) && path.matches("^/api/inventory/\\d+/(restock|consume)$"));

        if (isAdminOnly && !"ADMIN".equalsIgnoreCase(user.role())) {
            auditLogService.logEvent("RBAC_FORBIDDEN_403", user, clientIp, method + " " + path, "STAFF attempted ADMIN endpoint");
            sendJsonError(response, 403, "Không có quyền! Chỉ Quản lý (ADMIN) mới được thực hiện thao tác này.");
            return;
        }

        request.setAttribute("currentUser", user);
        request.setAttribute("resolvedClientIp", clientIp);
        filterChain.doFilter(request, response);
    }

    private void sendJsonError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        String escaped = message.replace("\\", "\\\\").replace("\"", "\\\"");
        response.getWriter().write("{\"error\":\"" + escaped + "\"}");
    }
}