package com.giatchan.controller;

import com.giatchan.security.AuditLogService;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@SuppressWarnings("null")
public class FinanceController {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final JdbcTemplate jdbcTemplate;
    private final AuditLogService auditLogService;

    public FinanceController(JdbcTemplate jdbcTemplate, AuditLogService auditLogService) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditLogService = auditLogService;
    }

    private String generateTxCode(String prefix) {
        StringBuilder sb = new StringBuilder(prefix);
        for (int i = 0; i < 8; i++) {
            sb.append(CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(CODE_ALPHABET.length())));
        }
        return sb.toString();
    }

    private boolean isAdmin(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        return attr instanceof TokenStore.SessionUser u && "ADMIN".equalsIgnoreCase(u.role());
    }

    // 1. Lay danh sach giao dich thu chi (Thu hep du lieu nhay cam cho STAFF: STAFF khong duoc xem so chi tieu OUT hay lich su tai chinh cu)
    @GetMapping("/transactions")
    public ResponseEntity<?> getTransactions(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q,
            HttpServletRequest request) {
        boolean callerIsAdmin = isAdmin(request);

        if (page == null) {
            if (!callerIsAdmin) {
                // STAFF chi duoc xem doanh thu ca trong ngay hom nay (phuc vu bo dem ca truc), an toan bo phieu chi OUT & lich su quy
                var todayShiftInOnly = jdbcTemplate.queryForList(
                        "SELECT id, trans_code, type, amount, description, created_at FROM transactions " +
                        "WHERE type = 'IN' AND DATE(created_at) = CURDATE() ORDER BY created_at DESC"
                );
                return ResponseEntity.ok(todayShiftInOnly);
            }
            var transactions = jdbcTemplate.queryForList(
                    "SELECT * FROM transactions ORDER BY created_at DESC"
            );
            return ResponseEntity.ok(transactions);
        }

        int pageNum = Math.max(1, page);
        int pageSize = (size != null && size > 0 && size <= 100) ? size : 10;
        if (!callerIsAdmin) {
            return ResponseEntity.ok(Map.of(
                    "content", List.of(),
                    "page", pageNum,
                    "size", pageSize,
                    "totalItems", 0,
                    "totalPages", 1
            ));
        }
        int offset = (pageNum - 1) * pageSize;

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();

        if (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type)) {
            where.append(" AND type = ? ");
            params.add(type.trim().toUpperCase());
        }
        if (q != null && !q.isBlank()) {
            String trimmedQ = q.trim();
            if (trimmedQ.length() > 100) trimmedQ = trimmedQ.substring(0, 100);
            where.append(" AND (trans_code LIKE ? OR description LIKE ?) ");
            String kw = "%" + trimmedQ + "%";
            params.add(kw);
            params.add(kw);
        }

        Integer totalItems = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM transactions" + where,
                Integer.class,
                params.toArray()
        );
        int total = totalItems != null ? totalItems : 0;

        List<Object> dataParams = new ArrayList<>(params);
        dataParams.add(pageSize);
        dataParams.add(offset);

        var content = jdbcTemplate.queryForList(
                "SELECT * FROM transactions" + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?",
                dataParams.toArray()
        );

        return ResponseEntity.ok(Map.of(
                "content", content,
                "page", pageNum,
                "size", pageSize,
                "totalItems", total,
                "totalPages", (int) Math.ceil((double) total / pageSize)
        ));
    }

    // 2. Ghi phieu thu / phieu chi moi (Chi ADMIN)
    @PostMapping("/transactions")
    public ResponseEntity<?> createTransaction(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        if (!isAdmin(request)) {
            return ResponseEntity.status(403).body(Map.of("error", "Chỉ Quản lý (ADMIN) mới có quyền ghi sổ quỹ thu/chi!"));
        }

        String type = body.get("type") != null ? body.get("type").toString().trim().toUpperCase() : "";
        String description = body.get("description") != null ? body.get("description").toString().trim() : "";

        int amount;
        try {
            amount = Integer.parseInt(String.valueOf(body.get("amount")).trim());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số tiền giao dịch phải là số nguyên hợp lệ!"));
        }

        if (!List.of("IN", "OUT").contains(type)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Loại giao dịch phải là IN hoặc OUT!"));
        }
        if (amount <= 0 || amount > 500_000_000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số tiền giao dịch không hợp lệ!"));
        }
        if (description.isEmpty() || description.length() > 300) {
            return ResponseEntity.badRequest().body(Map.of("error", "Nội dung giao dịch không hợp lệ (1–300 ký tự)!"));
        }

        // Chong ghi trung phieu thu don hang neu Client cu goi POST /api/transactions ngay sau PUT /api/orders/{id}/status
        if ("IN".equals(type) && description.startsWith("Thu tiền đơn ")) {
            String orderPrefix = description.split("\\s+-\\s+")[0].trim();
            if (orderPrefix.length() > "Thu tiền đơn ".length()) {
                Integer alreadyRecorded = jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM transactions WHERE type = 'IN' AND description LIKE ?",
                        Integer.class,
                        orderPrefix + "%"
                );
                if (alreadyRecorded != null && alreadyRecorded > 0) {
                    return ResponseEntity.ok(Map.of(
                            "message", "Phiếu thu của đơn hàng này đã được ghi nhận tự động!",
                            "deduplicated", true
                    ));
                }
            }
        }

        String rawCode = body.get("trans_code") != null ? body.get("trans_code").toString().trim() : "";
        String transCode = (!rawCode.isEmpty() && rawCode.length() <= 20)
                ? rawCode
                : generateTxCode(type.equals("IN") ? "THU-" : "CHI-");

        jdbcTemplate.update(
                "INSERT INTO transactions (trans_code, type, amount, description) VALUES (?, ?, ?, ?)",
                transCode, type, amount, description
        );
        TokenStore.SessionUser admin = (TokenStore.SessionUser) request.getAttribute("currentUser");
        auditLogService.logEvent("TRANSACTION_CREATED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                transCode, type + " amount=" + amount);
        return ResponseEntity.ok(Map.of("message", "Ghi sổ quỹ thành công!"));
    }

    // 3. Lay bang gia giat chan
    @GetMapping("/prices")
    public ResponseEntity<?> getPrices() {
        var results = jdbcTemplate.queryForList("SELECT * FROM prices");
        if (results.isEmpty()) {
            return ResponseEntity.ok(List.of(
                    Map.of("id", 1, "name", "Chăn to (Khách lẻ)", "price", "35000"),
                    Map.of("id", 2, "name", "Chăn nhỏ (Khách lẻ)", "price", "25000")
            ));
        }
        return ResponseEntity.ok(results);
    }

    // 4. Cap nhat bang gia giat chan (Chi ADMIN, dung @Transactional)
    @Transactional
    @PutMapping("/prices")
    public ResponseEntity<?> updatePrices(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        if (!isAdmin(request)) {
            return ResponseEntity.status(403).body(Map.of("error", "Chỉ Quản lý (ADMIN) mới có quyền cập nhật bảng giá!"));
        }

        Object rawPrices = body.get("prices");
        if (!(rawPrices instanceof List<?> prices) || prices.isEmpty() || prices.size() > 100) {
            return ResponseEntity.badRequest().body(Map.of("error", "Danh sách bảng giá không hợp lệ (1–100 mục)!"));
        }

        for (Object item : prices) {
            if (!(item instanceof Map<?, ?> p)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Dữ liệu bảng giá không hợp lệ!"));
            }
            String name = p.get("name") != null ? p.get("name").toString().trim() : "";
            String priceStr = p.get("price") != null ? p.get("price").toString().trim() : "";
            if (name.isEmpty() || name.length() > 120 || priceStr.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Tên dịch vụ và đơn giá không hợp lệ!"));
            }
            try {
                int val = Integer.parseInt(priceStr);
                if (val <= 0 || val > 50_000_000) {
                    return ResponseEntity.badRequest().body(Map.of("error", "Đơn giá phải nằm trong khoảng hợp lệ!"));
                }
            } catch (NumberFormatException e) {
                return ResponseEntity.badRequest().body(Map.of("error", "Đơn giá phải là số nguyên dương!"));
            }
        }

        jdbcTemplate.update("DELETE FROM prices");
        for (Object item : prices) {
            Map<?, ?> p = (Map<?, ?>) item;
            jdbcTemplate.update(
                    "INSERT INTO prices (name, price) VALUES (?, ?)",
                    p.get("name").toString().trim(),
                    p.get("price").toString().trim()
            );
        }
        TokenStore.SessionUser admin = (TokenStore.SessionUser) request.getAttribute("currentUser");
        auditLogService.logEvent("PRICES_UPDATED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                "prices", "Updated " + prices.size() + " price items");
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật bảng giá!"));
    }
}
