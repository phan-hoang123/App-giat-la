package com.giatchan.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class FinanceController {

    private final JdbcTemplate jdbcTemplate;

    public FinanceController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // 1. Lay danh sach giao dich thu chi (ho tro phan trang, loc, tim kiem)
    @GetMapping("/transactions")
    public ResponseEntity<?> getTransactions(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q) {

        if (page == null) {
            var transactions = jdbcTemplate.queryForList(
                    "SELECT * FROM transactions ORDER BY created_at DESC"
            );
            return ResponseEntity.ok(transactions);
        }

        int pageNum = Math.max(1, page);
        int pageSize = (size != null && size > 0 && size <= 100) ? size : 10;
        int offset = (pageNum - 1) * pageSize;

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();

        if (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type)) {
            where.append(" AND type = ? ");
            params.add(type.trim().toUpperCase());
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND (trans_code LIKE ? OR description LIKE ?) ");
            String kw = "%" + q.trim() + "%";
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

    // 2. Ghi phieu thu / phieu chi moi (co Validate phia Server)
    @PostMapping("/transactions")
    public ResponseEntity<?> createTransaction(@RequestBody Map<String, Object> body) {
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
        if (amount <= 0) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số tiền giao dịch phải lớn hơn 0!"));
        }
        if (description.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Nội dung giao dịch không được để trống!"));
        }

        String rawCode = body.get("trans_code") != null ? body.get("trans_code").toString().trim() : "";
        String transCode = !rawCode.isEmpty()
                ? rawCode
                : (type.equals("IN") ? "THU-" : "CHI-") + (System.currentTimeMillis() % 100000);

        jdbcTemplate.update(
                "INSERT INTO transactions (trans_code, type, amount, description) VALUES (?, ?, ?, ?)",
                transCode, type, amount, description
        );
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

    // 4. Cap nhat bang gia giat chan (dung @Transactional + DELETE thay TRUNCATE)
    @Transactional
    @PutMapping("/prices")
    public ResponseEntity<?> updatePrices(@RequestBody Map<String, Object> body) {
        Object rawPrices = body.get("prices");
        if (!(rawPrices instanceof List<?> prices) || prices.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Danh sách bảng giá không được trống!"));
        }

        for (Object item : prices) {
            if (!(item instanceof Map<?, ?> p)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Dữ liệu bảng giá không hợp lệ!"));
            }
            String name = p.get("name") != null ? p.get("name").toString().trim() : "";
            String price = p.get("price") != null ? p.get("price").toString().trim() : "";
            if (name.isEmpty() || price.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Tên dịch vụ và đơn giá không được để trống!"));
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
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật bảng giá!"));
    }
}