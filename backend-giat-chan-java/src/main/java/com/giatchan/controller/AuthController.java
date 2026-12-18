package com.giatchan.controller;

import com.giatchan.security.AuditLogService;
import com.giatchan.security.RateLimiter;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@SuppressWarnings("null")
public class AuthController {

    private final JdbcTemplate jdbcTemplate;
    private final TokenStore tokenStore;
    private final RateLimiter rateLimiter;
    private final AuditLogService auditLogService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
    // Hash gia dung de can bang thoi gian phan hoi khi SDT khong ton tai (chong Timing Enumeration)
    private final String dummyBcryptHash = passwordEncoder.encode(" DummyConstantTimingGuard#2026! ");

    public AuthController(
            JdbcTemplate jdbcTemplate,
            TokenStore tokenStore,
            RateLimiter rateLimiter,
            AuditLogService auditLogService
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.tokenStore = tokenStore;
        this.rateLimiter = rateLimiter;
        this.auditLogService = auditLogService;
    }

    // 1. API DANG NHAP (/api/login)
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String password = body.get("password") != null ? body.get("password").toString() : "";
        String clientIp = String.valueOf(request.getAttribute("resolvedClientIp"));

        if (phone.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ SĐT và mật khẩu!"));
        }
        if (!phone.matches("^0\\d{8,10}$") || password.length() > 72) {
            return ResponseEntity.badRequest().body(Map.of("error", "Thông tin đăng nhập không hợp lệ!"));
        }

        // Khoa tam thoi theo SĐT tai khoan de chong Brute-force phan tan qua nhieu IP
        String accountLockKey = "LOGIN_ACCT:" + phone;
        if (!rateLimiter.allow(accountLockKey, 6, 10 * 60 * 1000L)) {
            auditLogService.logRaw("ACCOUNT_LOCKED", null, phone, null, clientIp, "/api/login", "Account temporarily locked for 10m");
            return ResponseEntity.status(429).body(Map.of(
                    "error", "Tài khoản tạm khóa bảo vệ trong 10 phút do nhập sai quá nhiều lần!"
            ));
        }

        var users = jdbcTemplate.queryForList(
                "SELECT * FROM users WHERE phone = ?", phone
        );
        if (users.isEmpty()) {
            passwordEncoder.matches(password, dummyBcryptHash);
            auditLogService.logRaw("LOGIN_FAILED", null, phone, null, clientIp, "/api/login", "Unknown phone");
            return ResponseEntity.status(400).body(Map.of("error", "Sai SĐT hoặc Mật khẩu!"));
        }

        var user = users.get(0);
        Long id = ((Number) user.get("id")).longValue();
        String storedPass = (String) user.get("password");
        boolean isMatch = false;

        if (storedPass != null) {
            if (storedPass.startsWith("$2")) {
                isMatch = passwordEncoder.matches(password, storedPass);
            } else {
                // So sanh hang thoi gian (constant-time) cho du lieu cu & nang cap ngay len BCrypt
                isMatch = MessageDigest.isEqual(
                        password.getBytes(StandardCharsets.UTF_8),
                        storedPass.getBytes(StandardCharsets.UTF_8)
                );
                if (isMatch) {
                    jdbcTemplate.update(
                            "UPDATE users SET password = ? WHERE id = ?",
                            passwordEncoder.encode(password), id
                    );
                }
            }
        }

        if (!isMatch) {
            auditLogService.logRaw("LOGIN_FAILED", id, phone, null, clientIp, "/api/login", "Invalid password");
            return ResponseEntity.status(400).body(Map.of("error", "Sai SĐT hoặc Mật khẩu!"));
        }

        // Dang nhap dung -> xoa bo dem sai cua tai khoan
        rateLimiter.reset(accountLockKey);

        String name = String.valueOf(user.get("name"));
        String rawRole = user.get("role") != null ? user.get("role").toString().trim().toUpperCase() : "STAFF";
        String role = "ADMIN".equals(rawRole) ? "ADMIN" : "STAFF";

        String token = tokenStore.createSession(id, name, phone, role);
        auditLogService.logRaw("LOGIN_SUCCESS", id, phone, role, clientIp, "/api/login", "Session issued");

        return ResponseEntity.ok(Map.of(
                "message", "Đăng nhập thành công!",
                "token", token,
                "user", Map.of("id", id, "name", name, "phone", phone, "role", role)
        ));
    }

    // 1b. API DANG XUAT (/api/logout)
    @PostMapping("/logout")
    public ResponseEntity<?> logout(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            tokenStore.removeSession(authHeader.substring(7).trim());
        }
        return ResponseEntity.ok(Map.of("message", "Đã đăng xuất thành công!"));
    }

    // 1c. API LAY THONG TIN TAI KHOAN HIEN TAI (/api/me — khong can quet danh sach toan bo nhan su)
    @GetMapping("/me")
    public ResponseEntity<?> getCurrentProfile(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        if (!(attr instanceof TokenStore.SessionUser currentUser)) {
            return ResponseEntity.status(401).body(Map.of("error", "Chưa đăng nhập hoặc phiên đã hết hạn!"));
        }
        return ResponseEntity.ok(Map.of(
                "id", currentUser.id(),
                "name", currentUser.name(),
                "phone", currentUser.phone(),
                "role", currentUser.role()
        ));
    }

    // 1d. API DOI MAT KHAU CA NHAN AN TOAN (/api/me/password — Xac minh mat khau cu, ma hoa BCrypt & thu hoi toan bo phien cu)
    @PutMapping("/me/password")
    public ResponseEntity<?> changeOwnPassword(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        if (!(attr instanceof TokenStore.SessionUser currentUser)) {
            return ResponseEntity.status(401).body(Map.of("error", "Chưa đăng nhập hoặc phiên đã hết hạn!"));
        }

        String oldPassword = body.get("oldPassword") != null ? body.get("oldPassword").toString() : "";
        String newPassword = body.get("newPassword") != null ? body.get("newPassword").toString() : "";

        if (oldPassword.isEmpty() || newPassword.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!"));
        }
        if (newPassword.length() < 6 || newPassword.length() > 72) {
            return ResponseEntity.badRequest().body(Map.of("error", "Mật khẩu mới phải từ 6 đến 72 ký tự!"));
        }
        if (oldPassword.equals(newPassword)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Mật khẩu mới phải khác mật khẩu hiện tại!"));
        }

        var rows = jdbcTemplate.queryForList("SELECT password FROM users WHERE id = ?", currentUser.id());
        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy tài khoản người dùng!"));
        }

        String storedPass = (String) rows.get(0).get("password");
        boolean isOldMatch = false;
        if (storedPass != null) {
            if (storedPass.startsWith("$2")) {
                isOldMatch = passwordEncoder.matches(oldPassword, storedPass);
            } else {
                isOldMatch = MessageDigest.isEqual(
                        oldPassword.getBytes(StandardCharsets.UTF_8),
                        storedPass.getBytes(StandardCharsets.UTF_8)
                );
            }
        }
        if (!isOldMatch) {
            auditLogService.logEvent("PASSWORD_CHANGE_FAILED", currentUser, String.valueOf(request.getAttribute("resolvedClientIp")),
                    "user:" + currentUser.id(), "Wrong current password");
            return ResponseEntity.badRequest().body(Map.of("error", "Mật khẩu hiện tại không chính xác!"));
        }

        String newHash = passwordEncoder.encode(newPassword);
        jdbcTemplate.update("UPDATE users SET password = ? WHERE id = ?", newHash, currentUser.id());

        // Thu hoi toan bo token cu tren moi thiet bi & cap token moi cho phien hien tai
        tokenStore.revokeSessionsByUserId(currentUser.id());
        String freshToken = tokenStore.createSession(
                currentUser.id(), currentUser.name(), currentUser.phone(), currentUser.role()
        );
        auditLogService.logEvent("PASSWORD_CHANGED", currentUser, String.valueOf(request.getAttribute("resolvedClientIp")),
                "user:" + currentUser.id(), "Password updated & all prior sessions revoked");

        return ResponseEntity.ok(Map.of(
                "message", "Đã đổi mật khẩu an toàn và thu hồi các phiên đăng nhập cũ!",
                "token", freshToken
        ));
    }

    // 2. API TAO TAI KHOAN (/api/register) — DA KHOA: Chi ADMIN da dang nhap moi duoc phep goi
    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        if (!(attr instanceof TokenStore.SessionUser currentUser) || !"ADMIN".equalsIgnoreCase(currentUser.role())) {
            return ResponseEntity.status(403).body(Map.of("error", "Không có quyền! Chỉ Quản lý (ADMIN) mới được tạo tài khoản hệ thống."));
        }

        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String name = body.get("name") != null ? body.get("name").toString().trim() : "";
        String password = body.get("password") != null ? body.get("password").toString() : "";
        String requestedRole = body.get("role") != null ? body.get("role").toString().trim().toUpperCase() : "STAFF";
        String role = List.of("ADMIN", "STAFF").contains(requestedRole) ? requestedRole : "STAFF";

        if (phone.isEmpty() || name.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ họ tên, SĐT và mật khẩu!"));
        }
        if (name.length() > 100) {
            return ResponseEntity.badRequest().body(Map.of("error", "Họ tên không được vượt quá 100 ký tự!"));
        }
        if (!phone.matches("^0\\d{8,10}$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số điện thoại không hợp lệ!"));
        }
        if (password.length() < 6 || password.length() > 72) {
            return ResponseEntity.badRequest().body(Map.of("error", "Mật khẩu phải từ 6 đến 72 ký tự!"));
        }

        var existing = jdbcTemplate.queryForList(
                "SELECT id FROM users WHERE phone = ?", phone
        );
        if (!existing.isEmpty()) {
            return ResponseEntity.status(400).body(Map.of("error", "Số điện thoại này đã được đăng ký!"));
        }

        String hashedPassword = passwordEncoder.encode(password);
        jdbcTemplate.update(
                "INSERT INTO users (phone, name, password, role) VALUES (?, ?, ?, ?)",
                phone, name, hashedPassword, role
        );
        auditLogService.logEvent("USER_REGISTERED", currentUser, String.valueOf(request.getAttribute("resolvedClientIp")),
                "phone:" + phone, "Role=" + role);

        return ResponseEntity.ok(Map.of(
                "message", "Tạo tài khoản nhân sự thành công!",
                "name", name,
                "phone", phone,
                "role", role
        ));
    }

    // 3. API LAY SO DIA CHI KHACH HANG (/api/addresses — yeu cau Bearer Token)
    @GetMapping("/addresses")
    public ResponseEntity<?> getAddresses(@RequestParam("phone") String phone) {
        if (phone == null || phone.trim().isEmpty() || phone.trim().length() > 25) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng cung cấp số điện thoại hợp lệ!"));
        }
        var results = jdbcTemplate.queryForList(
                "SELECT id, address_text AS text FROM saved_addresses WHERE phone = ? ORDER BY id DESC LIMIT 10",
                phone.trim()
        );
        return ResponseEntity.ok(results);
    }

    // 4. API THEM DIA CHI MOI (/api/addresses — yeu cau Bearer Token)
    @PostMapping("/addresses")
    public ResponseEntity<?> addAddress(@RequestBody Map<String, Object> body) {
        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String text = body.get("text") != null ? body.get("text").toString().trim() : "";

        if (phone.isEmpty() || text.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ SĐT và địa chỉ!"));
        }
        if (phone.length() > 20 || text.length() > 250) {
            return ResponseEntity.badRequest().body(Map.of("error", "Dữ liệu SĐT hoặc địa chỉ vượt quá độ dài cho phép!"));
        }

        Integer existing = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM saved_addresses WHERE phone = ? AND address_text = ?",
                Integer.class, phone, text
        );
        if (existing != null && existing > 0) {
            return ResponseEntity.ok(Map.of("id", "0", "text", text));
        }

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                    "INSERT INTO saved_addresses (phone, address_text) VALUES (?, ?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, phone);
            ps.setString(2, text);
            return ps;
        }, keyHolder);

        Number generatedKey = keyHolder.getKey();
        String newId = generatedKey != null ? generatedKey.toString() : "0";
        return ResponseEntity.ok(Map.of("id", newId, "text", text));
    }
}
