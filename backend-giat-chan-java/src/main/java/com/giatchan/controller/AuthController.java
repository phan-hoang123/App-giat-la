package com.giatchan.controller;

import com.giatchan.security.TokenStore;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.*;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class AuthController {

    private final JdbcTemplate jdbcTemplate;
    private final TokenStore tokenStore;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);

    public AuthController(JdbcTemplate jdbcTemplate, TokenStore tokenStore) {
        this.jdbcTemplate = jdbcTemplate;
        this.tokenStore = tokenStore;
    }

    // 1. API DANG NHAP (/api/login)
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, Object> body) {
        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String password = body.get("password") != null ? body.get("password").toString() : "";

        if (phone.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ SĐT và mật khẩu!"));
        }
        if (!phone.matches("^0\\d{8,10}$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số điện thoại không hợp lệ!"));
        }

        var users = jdbcTemplate.queryForList(
                "SELECT * FROM users WHERE phone = ?", phone
        );
        if (users.isEmpty()) {
            return ResponseEntity.status(400).body(Map.of("error", "Sai SĐT hoặc Mật khẩu!"));
        }

        var user = users.get(0);
        String storedPass = (String) user.get("password");
        boolean isMatch = storedPass != null && (storedPass.startsWith("$2")
                ? passwordEncoder.matches(password, storedPass)
                : password.equals(storedPass));

        if (!isMatch) {
            return ResponseEntity.status(400).body(Map.of("error", "Sai SĐT hoặc Mật khẩu!"));
        }

        Long id = ((Number) user.get("id")).longValue();
        String name = String.valueOf(user.get("name"));
        String role = user.get("role") != null ? user.get("role").toString().toUpperCase() : "STAFF";

        String token = tokenStore.createSession(id, name, phone, role);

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

    // 2. API DANG KY TAI KHOAN (/api/register)
    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, Object> body) {
        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String name = body.get("name") != null ? body.get("name").toString().trim() : "";
        String password = body.get("password") != null ? body.get("password").toString() : "";
        String role = body.get("role") != null ? body.get("role").toString().trim().toUpperCase() : "STAFF";

        if (phone.isEmpty() || name.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ họ tên, SĐT và mật khẩu!"));
        }
        if (!phone.matches("^0\\d{8,10}$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số điện thoại không hợp lệ!"));
        }
        if (password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Mật khẩu phải có ít nhất 6 ký tự!"));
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

        return ResponseEntity.ok(Map.of(
                "message", "Đăng ký thành công!",
                "name", name,
                "phone", phone,
                "role", role
        ));
    }

    // 3. API LAY SO DIA CHI KHACH HANG (/api/addresses)
    @GetMapping("/addresses")
    public ResponseEntity<?> getAddresses(@RequestParam("phone") String phone) {
        if (phone == null || phone.trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng cung cấp số điện thoại!"));
        }
        var results = jdbcTemplate.queryForList(
                "SELECT id, address_text AS text FROM saved_addresses WHERE phone = ?", phone.trim()
        );
        return ResponseEntity.ok(results);
    }

    // 4. API THEM DIA CHI MOI (/api/addresses)
    @PostMapping("/addresses")
    public ResponseEntity<?> addAddress(@RequestBody Map<String, Object> body) {
        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String text = body.get("text") != null ? body.get("text").toString().trim() : "";

        if (phone.isEmpty() || text.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng nhập đầy đủ SĐT và địa chỉ!"));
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

        String newId = keyHolder.getKey() != null ? keyHolder.getKey().toString() : "0";
        return ResponseEntity.ok(Map.of("id", newId, "text", text));
    }
}