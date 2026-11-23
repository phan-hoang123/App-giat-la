package com.giatchan.filter;

import com.giatchan.security.TokenStore;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class AuthFilter extends OncePerRequestFilter {

    @Autowired
    private TokenStore tokenStore;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        String method = request.getMethod();

        // Cho qua preflight CORS và các API công khai
        if ("OPTIONS".equalsIgnoreCase(method)
                || path.equals("/api/login")
                || path.equals("/api/register")
                || !path.startsWith("/api/")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Lấy token từ header Authorization: Bearer <token>
        String authHeader = request.getHeader("Authorization");
        String token = (authHeader != null && authHeader.startsWith("Bearer "))
                ? authHeader.substring(7).trim()
                : null;

        TokenStore.SessionUser user = tokenStore.getSession(token);
        if (user == null) {
            sendJsonError(response, 401, "Chưa đăng nhập hoặc phiên đã hết hạn!");
            return;
        }

        // Danh sách API chỉ ADMIN mới được gọi
        boolean isAdminOnly =
                ("PUT".equalsIgnoreCase(method) && path.matches("^/api/orders/\\d+/status$"))
                || ("POST".equalsIgnoreCase(method) && path.equals("/api/transactions"))
                || ("PUT".equalsIgnoreCase(method) && path.equals("/api/prices"))
                || ("POST".equalsIgnoreCase(method) && path.equals("/api/staff"))
                || ("PUT".equalsIgnoreCase(method) && path.matches("^/api/staff/\\d+/toggle$"))
                || ("PUT".equalsIgnoreCase(method) && path.matches("^/api/inventory/\\d+/(restock|consume)$"));

        if (isAdminOnly && !"ADMIN".equalsIgnoreCase(user.role())) {
            sendJsonError(response, 403, "Không có quyền! Chỉ Quản lý (ADMIN) mới được thực hiện thao tác này.");
            return;
        }

        request.setAttribute("currentUser", user);
        filterChain.doFilter(request, response);
    }

    private void sendJsonError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.setHeader("Access-Control-Allow-Origin", "*");
        response.getWriter().write("{\"error\":\"" + message + "\"}");
    }
}