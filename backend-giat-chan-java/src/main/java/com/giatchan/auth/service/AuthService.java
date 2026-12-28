package com.giatchan.auth.service;

import com.giatchan.auth.dto.AuthDtos.*;
import com.giatchan.auth.enums.UserRole;
import com.giatchan.auth.repository.UserRepository;
import com.giatchan.common.exception.ApiException;
import com.giatchan.common.util.PhoneAndPiiUtils;
import com.giatchan.security.AuditLogService;
import com.giatchan.security.RateLimiter;
import com.giatchan.security.TokenStore;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.Optional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final TokenStore tokenStore;
    private final RateLimiter rateLimiter;
    private final AuditLogService auditLogService;
    private final BCryptPasswordEncoder passwordEncoder;
    private final String dummyBcryptHash;

    public AuthService(
            UserRepository userRepository,
            TokenStore tokenStore,
            RateLimiter rateLimiter,
            AuditLogService auditLogService,
            BCryptPasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.tokenStore = tokenStore;
        this.rateLimiter = rateLimiter;
        this.auditLogService = auditLogService;
        this.passwordEncoder = passwordEncoder;
        this.dummyBcryptHash = passwordEncoder.encode(" DummyConstantTimingGuard#2026! ");
    }

    public Map<String, Object> login(LoginRequest req, String clientIp) {
        String phone = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.phone() : null);
        String password = (req != null && req.password() != null) ? req.password() : "";

        if (phone.isEmpty() || password.isEmpty()) {
            throw ApiException.badRequest("Vui lòng nhập đầy đủ SĐT và mật khẩu!");
        }
        if (!PhoneAndPiiUtils.isValidVnPhone(phone) || password.length() > 72) {
            throw ApiException.badRequest("Thông tin đăng nhập không hợp lệ!");
        }

        String accountLockKey = "LOGIN_ACCT:" + phone;
        if (!rateLimiter.allow(accountLockKey, 6, 10 * 60 * 1000L)) {
            auditLogService.logRaw("ACCOUNT_LOCKED", null, phone, null, clientIp, "/api/login", "Account temporarily locked for 10m");
            throw ApiException.tooManyRequests("Tài khoản tạm khóa bảo vệ trong 10 phút do nhập sai quá nhiều lần!");
        }

        Optional<Map<String, Object>> userOpt = userRepository.findByPhone(phone);
        if (userOpt.isEmpty()) {
            passwordEncoder.matches(password, dummyBcryptHash);
            auditLogService.logRaw("LOGIN_FAILED", null, phone, null, clientIp, "/api/login", "Unknown phone");
            throw ApiException.badRequest("Sai SĐT hoặc Mật khẩu!");
        }

        Map<String, Object> user = userOpt.get();
        Long id = ((Number) user.get("id")).longValue();
        String storedPass = (String) user.get("password");

        if (!verifyAndUpgradePassword(id, password, storedPass, true)) {
            auditLogService.logRaw("LOGIN_FAILED", id, phone, null, clientIp, "/api/login", "Invalid password");
            throw ApiException.badRequest("Sai SĐT hoặc Mật khẩu!");
        }

        rateLimiter.reset(accountLockKey);
        String name = String.valueOf(user.get("name"));
        String role = UserRole.normalize(user.get("role"));

        String token = tokenStore.createSession(id, name, phone, role);
        auditLogService.logRaw("LOGIN_SUCCESS", id, phone, role, clientIp, "/api/login", "Session issued");

        return Map.of(
                "message", "Đăng nhập thành công!",
                "token", token,
                "user", new UserProfile(id, name, phone, role)
        );
    }

    public Map<String, Object> logout(String authHeader) {
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            tokenStore.removeSession(authHeader.substring(7).trim());
        }
        return Map.of("message", "Đã đăng xuất thành công!");
    }

    public UserProfile getCurrentProfile(TokenStore.SessionUser user) {
        return new UserProfile(user.id(), user.name(), user.phone(), user.role());
    }

    public Map<String, Object> changeOwnPassword(TokenStore.SessionUser currentUser, ChangePasswordRequest req, String clientIp) {
        String oldPassword = (req != null && req.oldPassword() != null) ? req.oldPassword() : "";
        String newPassword = (req != null && req.newPassword() != null) ? req.newPassword() : "";

        if (oldPassword.isEmpty() || newPassword.isEmpty()) {
            throw ApiException.badRequest("Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!");
        }
        if (newPassword.length() < 6 || newPassword.length() > 72) {
            throw ApiException.badRequest("Mật khẩu mới phải từ 6 đến 72 ký tự!");
        }
        if (oldPassword.equals(newPassword)) {
            throw ApiException.badRequest("Mật khẩu mới phải khác mật khẩu hiện tại!");
        }

        Map<String, Object> row = userRepository.findPasswordRowById(currentUser.id())
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy tài khoản người dùng!"));
        String storedPass = (String) row.get("password");

        if (!verifyAndUpgradePassword(currentUser.id(), oldPassword, storedPass, false)) {
            auditLogService.logEvent("PASSWORD_CHANGE_FAILED", currentUser, clientIp,
                    "user:" + currentUser.id(), "Wrong current password");
            throw ApiException.badRequest("Mật khẩu hiện tại không chính xác!");
        }

        userRepository.updatePasswordById(currentUser.id(), passwordEncoder.encode(newPassword));
        tokenStore.revokeSessionsByUserId(currentUser.id());
        String freshToken = tokenStore.createSession(
                currentUser.id(), currentUser.name(), currentUser.phone(), currentUser.role()
        );
        auditLogService.logEvent("PASSWORD_CHANGED", currentUser, clientIp,
                "user:" + currentUser.id(), "Password updated & all prior sessions revoked");

        return Map.of(
                "message", "Đã đổi mật khẩu an toàn và thu hồi các phiên đăng nhập cũ!",
                "token", freshToken
        );
    }

    public Map<String, Object> register(TokenStore.SessionUser admin, RegisterRequest req, String clientIp) {
        String phone = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.phone() : null);
        String name = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.name() : null);
        String password = (req != null && req.password() != null) ? req.password() : "";
        String role = UserRole.normalize(req != null ? req.role() : null);

        if (phone.isEmpty() || name.isEmpty() || password.isEmpty()) {
            throw ApiException.badRequest("Vui lòng nhập đầy đủ họ tên, SĐT và mật khẩu!");
        }
        if (name.length() > 100) {
            throw ApiException.badRequest("Họ tên không được vượt quá 100 ký tự!");
        }
        if (!PhoneAndPiiUtils.isValidVnPhone(phone)) {
            throw ApiException.badRequest("Số điện thoại không hợp lệ!");
        }
        if (password.length() < 6 || password.length() > 72) {
            throw ApiException.badRequest("Mật khẩu phải từ 6 đến 72 ký tự!");
        }
        if (userRepository.existsByPhone(phone)) {
            throw ApiException.badRequest("Số điện thoại này đã được đăng ký!");
        }

        userRepository.insert(phone, name, passwordEncoder.encode(password), role);
        auditLogService.logEvent("USER_REGISTERED", admin, clientIp, "phone:" + phone, "Role=" + role);

        return Map.of(
                "message", "Tạo tài khoản nhân sự thành công!",
                "name", name,
                "phone", phone,
                "role", role
        );
    }

    private boolean verifyAndUpgradePassword(Long userId, String rawPass, String storedPass, boolean upgradePlain) {
        if (storedPass == null) return false;
        if (storedPass.startsWith("$2")) {
            return passwordEncoder.matches(rawPass, storedPass);
        }
        boolean match = MessageDigest.isEqual(
                rawPass.getBytes(StandardCharsets.UTF_8),
                storedPass.getBytes(StandardCharsets.UTF_8)
        );
        if (match && upgradePlain) {
            userRepository.updatePasswordById(userId, passwordEncoder.encode(rawPass));
        }
        return match;
    }
}
