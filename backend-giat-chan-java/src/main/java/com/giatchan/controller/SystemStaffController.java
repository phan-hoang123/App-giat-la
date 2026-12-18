package com.giatchan.controller;

import com.giatchan.security.AuditLogService;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api")
@SuppressWarnings("null")
public class SystemStaffController {

    private final JdbcTemplate jdbcTemplate;
    private final TokenStore tokenStore;
    private final AuditLogService auditLogService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);

    public SystemStaffController(JdbcTemplate jdbcTemplate, TokenStore tokenStore, AuditLogService auditLogService) {
        this.jdbcTemplate = jdbcTemplate;
        this.tokenStore = tokenStore;
        this.auditLogService = auditLogService;
    }

    private TokenStore.SessionUser requireAdmin(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        if (attr instanceof TokenStore.SessionUser u && "ADMIN".equalsIgnoreCase(u.role())) {
            return u;
        }
        return null;
    }

    private String maskStaffPhone(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) return "---";
        String clean = rawPhone.trim();
        if (clean.length() < 7) return "***";
        return clean.substring(0, 3) + "****" + clean.substring(clean.length() - 3);
    }

    // 1. Lay danh sach nhan su va quyen tu bang users (An bot SDT nhan su khac neu nguoi goi chi la STAFF)
    @GetMapping("/staff")
    public ResponseEntity<?> getStaffList(HttpServletRequest request) {
        TokenStore.SessionUser caller = (request.getAttribute("currentUser") instanceof TokenStore.SessionUser u) ? u : null;
        boolean callerIsAdmin = caller != null && "ADMIN".equalsIgnoreCase(caller.role());

        String sql = "SELECT id, phone, name, UPPER(IFNULL(role, 'STAFF')) AS role, created_at FROM users ORDER BY id ASC";
        List<Map<String, Object>> users = jdbcTemplate.queryForList(sql);

        List<Map<String, Object>> formatted = new ArrayList<>();
        for (Map<String, Object> u : users) {
            Map<String, Object> item = new HashMap<>();
            Long uid = (u.get("id") instanceof Number n) ? n.longValue() : null;
            String phone = u.get("phone") != null ? u.get("phone").toString() : "";
            boolean isSelf = caller != null && Objects.equals(caller.id(), uid);

            String rawRole = u.get("role") != null ? u.get("role").toString().toUpperCase() : "STAFF";
            item.put("id", u.get("id"));
            item.put("name", u.get("name"));
            item.put("phone", (callerIsAdmin || isSelf) ? phone : maskStaffPhone(phone));
            item.put("role", "ADMIN".equals(rawRole) ? "ADMIN" : "STAFF");
            item.put("active", 1);
            formatted.add(item);
        }
        return ResponseEntity.ok(formatted);
    }

    // 2. Them nhan vien moi & cap quyen App/Web (Chi ADMIN)
    @PostMapping("/staff")
    public ResponseEntity<?> createOrUpdateStaff(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        TokenStore.SessionUser admin = requireAdmin(request);
        if (admin == null) {
            return ResponseEntity.status(403).body(Map.of("error", "Không có quyền! Chỉ Quản lý (ADMIN) mới được quản lý nhân sự."));
        }

        String name = body.get("name") != null ? body.get("name").toString().trim() : "";
        String phone = body.get("phone") != null ? body.get("phone").toString().trim() : "";
        String password = body.get("password") != null ? body.get("password").toString() : "";
        String requestedRole = body.get("role") != null ? body.get("role").toString().trim().toUpperCase() : "STAFF";
        String role = List.of("ADMIN", "STAFF").contains(requestedRole) ? requestedRole : "STAFF";

        if (name.isEmpty() || phone.isEmpty() || password.isEmpty()) {
            return ResponseEntity.status(400).body(Map.of("error", "Vui lòng nhập đủ tên, SĐT và mật khẩu!"));
        }
        if (name.length() > 100 || !phone.matches("^0\\d{8,10}$")) {
            return ResponseEntity.status(400).body(Map.of("error", "Họ tên hoặc SĐT nhân sự không hợp lệ!"));
        }
        if (password.length() < 6 || password.length() > 72) {
            return ResponseEntity.status(400).body(Map.of("error", "Mật khẩu nhân sự phải từ 6 đến 72 ký tự!"));
        }

        String hashedPassword = passwordEncoder.encode(password);
        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id FROM users WHERE phone = ?", phone
        );

        if (!existing.isEmpty()) {
            jdbcTemplate.update(
                    "UPDATE users SET name = ?, password = ?, role = ? WHERE phone = ?",
                    name, hashedPassword, role, phone
            );
            // Thu hoi phien cu ngay lap tuc khi doi mat khau / quyen
            tokenStore.revokeSessionsByPhone(phone);
            auditLogService.logEvent("STAFF_UPDATED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                    "phone:" + phone, "Updated role=" + role + " & revoked prior sessions");
            return ResponseEntity.ok(Map.of("message", "Đã cập nhật thông tin, quyền & làm mới phiên đăng nhập nhân sự!"));
        } else {
            jdbcTemplate.update(
                    "INSERT INTO users (phone, name, password, role) VALUES (?, ?, ?, ?)",
                    phone, name, hashedPassword, role
            );
            auditLogService.logEvent("STAFF_CREATED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                    "phone:" + phone, "Created role=" + role);
            return ResponseEntity.ok(Map.of("message", "Đã thêm nhân viên thành công!"));
        }
    }

    // 3. Doi quyen nhanh ADMIN <-> STAFF (Chi ADMIN, chan tu ha quyen chinh minh & thu hoi phien cu)
    @PutMapping("/staff/{id}/toggle")
    public ResponseEntity<?> toggleStaffRole(@PathVariable("id") Long userId, HttpServletRequest request) {
        TokenStore.SessionUser admin = requireAdmin(request);
        if (admin == null) {
            return ResponseEntity.status(403).body(Map.of("error", "Không có quyền! Chỉ Quản lý (ADMIN) mới được thay đổi phân quyền."));
        }
        if (Objects.equals(admin.id(), userId)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Không thể tự hạ quyền tài khoản Quản lý đang đăng nhập!"));
        }

        String sql = "UPDATE users SET role = CASE WHEN UPPER(IFNULL(role, 'STAFF')) = 'ADMIN' THEN 'STAFF' ELSE 'ADMIN' END WHERE id = ?";
        int updated = jdbcTemplate.update(sql, userId);
        if (updated == 0) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy tài khoản nhân sự!"));
        }

        // Thu hoi ngay toan bo token cua tai khoan vua bi doi quyen
        tokenStore.revokeSessionsByUserId(userId);
        auditLogService.logEvent("STAFF_ROLE_TOGGLED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                "userId:" + userId, "Toggled ADMIN/STAFF & revoked sessions");
        return ResponseEntity.ok(Map.of("message", "Đã chuyển đổi quyền ADMIN / STAFF & thu hồi phiên cũ!"));
    }

    // 4. Cac API Ton kho vat tu (/api/inventory)
    @GetMapping("/inventory")
    public ResponseEntity<?> getInventory() {
        return ResponseEntity.ok(jdbcTemplate.queryForList("SELECT * FROM inventory"));
    }

    @PutMapping("/inventory/{id}/restock")
    public ResponseEntity<?> restockInventory(
            @PathVariable("id") Long id,
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        if (requireAdmin(request) == null) {
            return ResponseEntity.status(403).body(Map.of("error", "Chỉ Quản lý (ADMIN) mới được nhập kho vật tư!"));
        }
        int added;
        try {
            added = Integer.parseInt(String.valueOf(body.get("added_amount")).trim());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số lượng nhập kho không hợp lệ!"));
        }
        if (added <= 0 || added > 10000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số lượng nhập kho phải từ 1 đến 10.000!"));
        }
        int updated = jdbcTemplate.update("UPDATE inventory SET stock = stock + ? WHERE id = ?", added, id);
        if (updated == 0) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy vật tư trong kho!"));
        }
        return ResponseEntity.ok(Map.of("message", "Đã nhập kho thành công!"));
    }

    @PutMapping("/inventory/{id}/consume")
    public ResponseEntity<?> consumeInventory(@PathVariable("id") Long id, HttpServletRequest request) {
        if (requireAdmin(request) == null) {
            return ResponseEntity.status(403).body(Map.of("error", "Chỉ Quản lý (ADMIN) mới được xuất trừ kho vật tư!"));
        }
        int updated = jdbcTemplate.update("UPDATE inventory SET stock = GREATEST(stock - 1, 0) WHERE id = ?", id);
        if (updated == 0) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy vật tư trong kho!"));
        }
        return ResponseEntity.ok(Map.of("message", "Đã trừ kho thành công!"));
    }

    // 5. API Tra cuu Nhat ky Kiem toan Bao mat ben vung (Chi ADMIN)
    @GetMapping("/audit-logs")
    public ResponseEntity<?> getAuditLogs(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String action,
            HttpServletRequest request) {
        if (requireAdmin(request) == null) {
            return ResponseEntity.status(403).body(Map.of("error", "Chỉ Quản lý (ADMIN) mới được xem nhật ký kiểm toán bảo mật!"));
        }
        return ResponseEntity.ok(auditLogService.queryLogs(page, size, action));
    }
}
