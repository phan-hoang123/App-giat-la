package com.giatchan.controller;

import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final JdbcTemplate jdbcTemplate;

    public OrderController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private boolean isAdmin(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        return attr instanceof TokenStore.SessionUser u && "ADMIN".equalsIgnoreCase(u.role());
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
            String trimmedQ = q.trim();
            if (trimmedQ.length() > 100) trimmedQ = trimmedQ.substring(0, 100);
            where.append(" AND (order_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR address LIKE ? OR items LIKE ?) ");
            String kw = "%" + trimmedQ + "%";
            params.add(kw);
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

        if (customerName.isEmpty() || customerName.length() > 100) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tên khách hàng không hợp lệ (1–100 ký tự)!"));
        }
        if (customerPhone.length() > 20 || address.length() > 300 || items.length() > 2000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Thông tin đơn hàng vượt quá độ dài cho phép!"));
        }
        if (items.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Chi tiết dịch vụ giặt không được để trống!"));
        }
        if (totalAmount <= 0 || totalAmount > 100_000_000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền đơn hàng không hợp lệ!"));
        }

        String rawCode = body.get("order_code") != null ? body.get("order_code").toString().trim() : "";
        String orderCode = (!rawCode.isEmpty() && rawCode.length() <= 20)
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

    // 2b. Sua thong tin & danh sach mon theo bang gia (Chi ADMIN)
    @Transactional
    @PutMapping("/{id}")
    public ResponseEntity<?> updateOrder(
            @PathVariable("id") Long orderId,
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        if (!isAdmin(request)) {
            return ResponseEntity.status(403).body(Map.of(
                    "error", "Chỉ Quản lý (ADMIN) mới có quyền sửa đơn hàng!"
            ));
        }

        var rows = jdbcTemplate.queryForList("SELECT * FROM orders WHERE id = ?", orderId);
        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy đơn hàng cần sửa!"));
        }

        Map<String, Object> existing = rows.get(0);
        String currentStatus = existing.get("status") != null
                ? existing.get("status").toString().trim().toUpperCase()
                : "";
        if ("COMPLETED".equals(currentStatus) || "CANCELLED".equals(currentStatus)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Không thể sửa đơn hàng đã trả hoặc đã hủy!"
            ));
        }

        String customerName = body.get("customer_name") != null
                ? body.get("customer_name").toString().trim()
                : "";
        String customerPhone = body.get("customer_phone") != null
                ? body.get("customer_phone").toString().trim()
                : "";
        String address = body.get("address") != null
                ? body.get("address").toString().trim()
                : "";
        String items = body.get("items") != null
                ? body.get("items").toString().trim()
                : "";

        int totalAmount;
        try {
            totalAmount = Integer.parseInt(String.valueOf(body.get("total_amount")).trim());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền phải là số nguyên hợp lệ!"));
        }

        if (customerName.isEmpty() || customerName.length() > 100) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tên khách hàng không hợp lệ (1–100 ký tự)!"));
        }
        if (customerPhone.length() > 20 || address.length() > 300 || items.length() > 2000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Thông tin đơn hàng vượt quá độ dài cho phép!"));
        }
        if (items.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Vui lòng chọn ít nhất 1 món trong bảng giá!"));
        }
        if (totalAmount <= 0 || totalAmount > 100_000_000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền đơn hàng không hợp lệ!"));
        }

        jdbcTemplate.update(
                "UPDATE orders SET customer_name = ?, customer_phone = ?, address = ?, items = ?, total_amount = ? WHERE id = ?",
                customerName, customerPhone, address, items, totalAmount, orderId
        );

        // Neu the don hang dang gop nhieu dong cung ngay -> xoa cac dong phu da gop vao dong chinh
        Object rawMerged = body.get("merged_ids");
        if (rawMerged instanceof List<?> mergedList) {
            for (Object item : mergedList) {
                if (item == null) continue;
                try {
                    Long extraId = Long.parseLong(item.toString().trim());
                    if (!extraId.equals(orderId)) {
                        jdbcTemplate.update(
                                "DELETE FROM orders WHERE id = ? AND status NOT IN ('COMPLETED', 'CANCELLED')",
                                extraId
                        );
                    }
                } catch (NumberFormatException ignored) {
                }
            }
        }

        if (!customerPhone.isEmpty() && !address.isEmpty()) {
            Integer addrCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM saved_addresses WHERE phone = ? AND address_text = ?",
                    Integer.class, customerPhone, address
            );
            if (addrCount == null || addrCount == 0) {
                jdbcTemplate.update(
                        "INSERT INTO saved_addresses (phone, address_text) VALUES (?, ?)",
                        customerPhone, address
                );
            }
        }

        return ResponseEntity.ok(Map.of(
                "message", "Đã cập nhật đơn hàng thành công!",
                "id", orderId
        ));
    }

    // 3. Cap nhat trang thai don hang (Chi ADMIN)
    @PutMapping("/{id}/status")
    public ResponseEntity<?> updateOrderStatus(
            @PathVariable("id") Long orderId,
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        if (!isAdmin(request)) {
            return ResponseEntity.status(403).body(Map.of("error", "Chỉ Quản lý (ADMIN) mới có quyền đổi trạng thái quản trị / trả hàng!"));
        }

        String newStatus = body.get("newStatus") != null ? body.get("newStatus").toString().trim().toUpperCase() : "";
        if (!List.of("WEB_BOOKING", "NEED_PICKUP", "PROCESSING", "COMPLETED", "CANCELLED").contains(newStatus)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Trạng thái đơn hàng không hợp lệ!"));
        }

        int updated = jdbcTemplate.update("UPDATE orders SET status = ? WHERE id = ?", newStatus, orderId);
        if (updated == 0) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy đơn hàng!"));
        }
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật trạng thái!", "status", newStatus));
    }

    // 4. Tiep nhan & chot don tu Lich dat Web vao Kho giat
    // BAO MAT [HIGH-02]: Bat buoc don phai dang o trang thai WEB_BOOKING, ngan STAFF sua/huy don cu da hoan thanh!
    @PutMapping("/{id}/confirm-booking")
    public ResponseEntity<?> confirmWebBooking(
            @PathVariable("id") Long orderId,
            @RequestBody Map<String, Object> body) {
        var rows = jdbcTemplate.queryForList("SELECT * FROM orders WHERE id = ?", orderId);
        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy lịch đặt cần xác nhận!"));
        }
        Map<String, Object> existing = rows.get(0);
        String currentStatus = existing.get("status") != null
                ? existing.get("status").toString().trim().toUpperCase()
                : "";

        if (!"WEB_BOOKING".equals(currentStatus)) {
            return ResponseEntity.status(403).body(Map.of(
                    "error", "Chỉ được phép xác nhận tiếp nhận đối với đơn đang ở trạng thái Lịch hẹn Web (WEB_BOOKING)!"
            ));
        }

        String customerName = body.get("customer_name") != null
                ? body.get("customer_name").toString().trim()
                : String.valueOf(existing.get("customer_name"));
        String customerPhone = body.get("customer_phone") != null
                ? body.get("customer_phone").toString().trim()
                : String.valueOf(existing.getOrDefault("customer_phone", ""));
        String address = body.get("address") != null
                ? body.get("address").toString().trim()
                : String.valueOf(existing.getOrDefault("address", ""));
        String items = body.get("items") != null
                ? body.get("items").toString().trim()
                : String.valueOf(existing.getOrDefault("items", ""));
        String nextStatus = body.get("newStatus") != null
                ? body.get("newStatus").toString().trim().toUpperCase()
                : "NEED_PICKUP";

        if (!List.of("NEED_PICKUP", "PROCESSING", "CANCELLED").contains(nextStatus)) {
            nextStatus = "NEED_PICKUP";
        }

        if (customerName.isEmpty() || customerName.length() > 100
                || customerPhone.length() > 20 || address.length() > 300 || items.length() > 2000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Thông tin tiếp nhận lịch đặt không hợp lệ!"));
        }

        int totalAmount = 0;
        if (body.get("total_amount") != null) {
            try {
                totalAmount = Integer.parseInt(String.valueOf(body.get("total_amount")).trim());
            } catch (Exception e) {
                return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền phải là số nguyên hợp lệ!"));
            }
        } else if (existing.get("total_amount") instanceof Number num) {
            totalAmount = num.intValue();
        }

        if ((!"CANCELLED".equals(nextStatus) && totalAmount < 0) || totalAmount > 100_000_000) {
            return ResponseEntity.badRequest().body(Map.of("error", "Tổng tiền đơn hàng không hợp lệ!"));
        }

        jdbcTemplate.update(
                "UPDATE orders SET customer_name = ?, customer_phone = ?, address = ?, items = ?, total_amount = ?, status = ? WHERE id = ? AND status = 'WEB_BOOKING'",
                customerName, customerPhone, address, items, totalAmount, nextStatus, orderId
        );

        if (!customerPhone.isEmpty() && !address.isEmpty()) {
            Integer addrCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM saved_addresses WHERE phone = ? AND address_text = ?",
                    Integer.class, customerPhone, address
            );
            if (addrCount == null || addrCount == 0) {
                jdbcTemplate.update(
                        "INSERT INTO saved_addresses (phone, address_text) VALUES (?, ?)",
                        customerPhone, address
                );
            }
        }

        return ResponseEntity.ok(Map.of(
                "message", "Đã xác nhận tiếp nhận lịch đặt Web vào kho!",
                "id", orderId,
                "status", nextStatus
        ));
    }
}