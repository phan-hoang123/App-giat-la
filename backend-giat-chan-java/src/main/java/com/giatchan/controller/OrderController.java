package com.giatchan.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.web.bind.annotation.*;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
@CrossOrigin(origins = "*")
public class OrderController {

    private final JdbcTemplate jdbcTemplate;

    public OrderController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // 1. Lay danh sach don hang (ho tro phan trang, tim kiem, loc trang thai)
    @GetMapping
    public ResponseEntity<?> getAllOrders(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q) {

        if (page == null) {
            var orders = jdbcTemplate.queryForList(
                    "SELECT * FROM orders ORDER BY created_at DESC"
            );
            return ResponseEntity.ok(orders);
        }

        int pageNum = Math.max(1, page);
        int pageSize = (size != null && size > 0 && size <= 100) ? size : 10;
        int offset = (pageNum - 1) * pageSize;

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = new ArrayList<>();

        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            where.append(" AND status = ? ");
            params.add(status.trim().toUpperCase());
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND (order_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR address LIKE ?) ");
            String kw = "%" + q.trim() + "%";
            params.add(kw);
            params.add(kw);
            params.add(kw);
            params.add(kw);
        }

        Integer totalItems = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders" + where,
                Integer.class,
                params.toArray()
        );
        int total = totalItems != null ? totalItems : 0;

        List<Object> dataParams = new ArrayList<>(params);
        dataParams.add(pageSize);
        dataParams.add(offset);

        var content = jdbcTemplate.queryForList(
                "SELECT * FROM orders" + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?",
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

    // 2. Tao don hang moi (Mac dinh NEED_PICKUP, co Validate phia Server)
    @PostMapping
    public ResponseEntity<?> createOrder(@RequestBody Map<String, Object> body) {
        String customerName = body.get("customer_name") != null ? body.get("customer_name").toString().trim() : "";
        String customerPhone = body.get("customer_phone") != null ? body.get("customer_phone").toString().trim() : "";
        String address = body.get("address") != null ? body.get("address").toString().trim() : "";
        String items = body.get("items") != null ? body.get("items").toString().trim() : "";

        int totalAmount;
        try {
            totalAmount = Integer.parseInt(String.valueOf(body.get("total_amount")).trim());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền phải là số nguyên hợp lệ!"));
        }

        if (customerName.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tên khách hàng không được để trống!"));
        }
        if (items.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Chi tiết dịch vụ giặt không được để trống!"));
        }
        if (totalAmount <= 0) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền đơn hàng phải lớn hơn 0!"));
        }

        String rawCode = body.get("order_code") != null ? body.get("order_code").toString().trim() : "";
        String orderCode = !rawCode.isEmpty()
                ? rawCode
                : "DH" + (System.currentTimeMillis() % 1000000);

        String sql = "INSERT INTO orders (order_code, customer_name, customer_phone, address, items, total_amount, status) " +
                "VALUES (?, ?, ?, ?, ?, ?, 'NEED_PICKUP')";

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, orderCode);
            ps.setString(2, customerName);
            ps.setString(3, customerPhone);
            ps.setString(4, address);
            ps.setString(5, items);
            ps.setInt(6, totalAmount);
            return ps;
        }, keyHolder);

        Number newId = keyHolder.getKey() != null ? keyHolder.getKey().longValue() : 0;
        return ResponseEntity.ok(Map.of(
                "message", "Lưu đơn hàng thành công!",
                "id", newId
        ));
    }

    // 3. Cap nhat trang thai don hang (Tra chan / Hoan thanh)
    @PutMapping("/{id}/status")
    public ResponseEntity<?> updateOrderStatus(
            @PathVariable("id") Long orderId,
            @RequestBody Map<String, Object> body) {
        String newStatus = body.get("newStatus") != null ? body.get("newStatus").toString().trim().toUpperCase() : "";
        if (!List.of("NEED_PICKUP", "PROCESSING", "COMPLETED").contains(newStatus)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Trạng thái đơn hàng không hợp lệ!"));
        }

        int updated = jdbcTemplate.update("UPDATE orders SET status = ? WHERE id = ?", newStatus, orderId);
        if (updated == 0) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy đơn hàng!"));
        }
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật trạng thái!"));
    }
}