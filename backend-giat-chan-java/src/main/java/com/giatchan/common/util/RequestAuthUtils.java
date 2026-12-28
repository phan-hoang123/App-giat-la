package com.giatchan.common.util;

import com.giatchan.common.exception.ApiException;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;

public final class RequestAuthUtils {
    private RequestAuthUtils() {}

    public static TokenStore.SessionUser getCurrentUser(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        return (attr instanceof TokenStore.SessionUser u) ? u : null;
    }

    public static TokenStore.SessionUser requireAuthenticated(HttpServletRequest request) {
        TokenStore.SessionUser user = getCurrentUser(request);
        if (user == null) {
            throw ApiException.unauthorized("Chưa đăng nhập hoặc phiên đã hết hạn!");
        }
        return user;
    }

    public static boolean isAdmin(HttpServletRequest request) {
        TokenStore.SessionUser user = getCurrentUser(request);
        return user != null && "ADMIN".equalsIgnoreCase(user.role());
    }

    public static TokenStore.SessionUser requireAdmin(HttpServletRequest request, String forbiddenMessage) {
        TokenStore.SessionUser user = getCurrentUser(request);
        if (user == null || !"ADMIN".equalsIgnoreCase(user.role())) {
            throw ApiException.forbidden(forbiddenMessage);
        }
        return user;
    }

    public static String getClientIp(HttpServletRequest request) {
        return String.valueOf(request.getAttribute("resolvedClientIp"));
    }
}
