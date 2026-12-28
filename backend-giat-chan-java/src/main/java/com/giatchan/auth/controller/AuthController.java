package com.giatchan.auth.controller;

import com.giatchan.auth.dto.AuthDtos.*;
import com.giatchan.auth.service.AuthService;
import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest body, HttpServletRequest request) {
        return ResponseEntity.ok(authService.login(body, RequestAuthUtils.getClientIp(request)));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        return ResponseEntity.ok(authService.logout(authHeader));
    }

    @GetMapping("/me")
    public ResponseEntity<UserProfile> getCurrentProfile(HttpServletRequest request) {
        return ResponseEntity.ok(authService.getCurrentProfile(RequestAuthUtils.requireAuthenticated(request)));
    }

    @PutMapping("/me/password")
    public ResponseEntity<?> changeOwnPassword(@RequestBody ChangePasswordRequest body, HttpServletRequest request) {
        TokenStore.SessionUser user = RequestAuthUtils.requireAuthenticated(request);
        return ResponseEntity.ok(authService.changeOwnPassword(user, body, RequestAuthUtils.getClientIp(request)));
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest body, HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Không có quyền! Chỉ Quản lý (ADMIN) mới được tạo tài khoản hệ thống.");
        return ResponseEntity.ok(authService.register(admin, body, RequestAuthUtils.getClientIp(request)));
    }
}
