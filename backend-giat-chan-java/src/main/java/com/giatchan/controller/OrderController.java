package com.giatchan.controller;

import com.giatchan.security.AuditLogService;
import com.giatchan.security.OrderPriceValidator;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@RestController
@RequestMapping("/api/orders")
@SuppressWarnings("null")
public class OrderController {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final JdbcTemplate jdbcTemplate;
    private final OrderPriceValidator priceValidator;
    private final AuditLogService auditLogService;

    public OrderController(
            JdbcTemplate jdbcTemplate,
            OrderPriceValidator priceValidator,
            AuditLogService auditLogService
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.priceValidator = priceValidator;
        this.auditLogService = auditLogService;
    }

    private String generateSecureCode(String prefix, int randomLen) {
        StringBuilder sb = new StringBuilder(prefix);
        for (int i = 0; i < randomLen; i++) {
            sb.append(CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(CODE_ALPHABET.length())));
        }
        return sb.toString();
    }

    private boolean isAdmin(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        return attr instanceof TokenStore.SessionUser u && "ADMIN".equalsIgnoreCase(u.role());
    }

    // 1. Lay danh sach don hang (ho tro phan trang, tim kiem, loc trang thai; gioi han du lieu lich su cho STAFF)
    @GetMapping
    public ResponseEntity<?> getAllOrders(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            HttpServletRequest request) {

        if (page == null) {
            if (isAdmin(request)) {
                var orders = jdbcTemplate.queryForList(
                        "SELECT * FROM orders ORDER BY created_at DESC"
                );
                return ResponseEntity.ok(orders);
            }
            // STAFF chi tai cac don dang van hanh hoac 300 don gan nhat de chong xuat toan bo kho du lieu lich su
            var orders = jdbcTemplate.queryForList(
                    "SELECT * FROM orders ORDER BY created_at DESC LIMIT 300"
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

        String countSql = "SELECT COUNT(*) FROM orders" + where.toString();
        Integer totalItems = jdbcTemplate.queryForObject(
                countSql,
                Integer.class,
                params.toArray()
        );
        int total = totalItems != null ? totalItems : 0;

        List<Object> dataParams = new ArrayList<>(params);
        dataParams.add(pageSize);
        dataParams.add(offset);

        String selectSql = "SELECT * FROM orders" + where.toString() + " ORDER BY created_at DESC LIMIT ? OFFSET ?";
        var content = jdbcTemplate.queryForList(
                selectSql,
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

    // 2. Tao don hang moi (Mac dinh NEED_PICKUP, doi chieu don gia & tong tien voi bang `prices` phia Server)
    @PostMapping
    public ResponseEntity<?> createOrder(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        boolean callerIsAdmin = isAdmin(request);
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

        OrderPriceValidator.PriceCheckResult priceCheck =
                priceValidator.validateOrderAmount(items, totalAmount, callerIsAdmin, false);
        if (!priceCheck.valid()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", Objects.requireNonNullElse(priceCheck.errorMessage(), "Tổng tiền đơn hàng không hợp lệ!")
            ));
        }
        int verifiedTotal = priceCheck.verifiedTotal();

        String rawCode = body.get("order_code") != null ? body.get("order_code").toString().trim() : "";
        String orderCode = (!rawCode.isEmpty() && rawCode.length() <= 20)
                ? rawCode
                : generateSecureCode("DH", 8);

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
            ps.setInt(6, verifiedTotal);
            return ps;
        }, keyHolder);

        Number generatedKey = keyHolder.getKey();
        long newId = generatedKey != null ? generatedKey.longValue() : 0L;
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

        var rows = jdbcTemplate.queryForList("SELECT * FROM orders WHERE id = ? FOR UPDATE", orderId);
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
        OrderPriceValidator.PriceCheckResult priceCheck =
                priceValidator.validateOrderAmount(items, totalAmount, true, false);
        if (!priceCheck.valid()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", Objects.requireNonNullElse(priceCheck.errorMessage(), "Tổng tiền đơn hàng không hợp lệ!")
            ));
        }
        totalAmount = priceCheck.verifiedTotal();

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

        TokenStore.SessionUser admin = (TokenStore.SessionUser) request.getAttribute("currentUser");
        auditLogService.logEvent("ORDER_UPDATED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                "orderId:" + orderId, "totalAmount=" + totalAmount);

        return ResponseEntity.ok(Map.of(
                "message", "Đã cập nhật đơn hàng thành công!",
                "id", orderId
        ));
    }

    // 3. Cap nhat trang thai don hang + Tu dong ghi phieu thu nguyen tu (Chi ADMIN, khoa dong FOR UPDATE chong Race Condition)
    @Transactional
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

        var rows = jdbcTemplate.queryForList(
                "SELECT id, order_code, customer_name, customer_phone, total_amount, status FROM orders WHERE id = ? FOR UPDATE",
                orderId
        );
        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Không tìm thấy đơn hàng!"));
        }

        Map<String, Object> existing = rows.get(0);
        String currentStatus = existing.get("status") != null
                ? existing.get("status").toString().trim().toUpperCase()
                : "";

        if ("COMPLETED".equals(currentStatus) && "COMPLETED".equals(newStatus)) {
            return ResponseEntity.status(409).body(Map.of(
                    "error", "Đơn hàng này đã được trả khách và ghi nhận doanh thu trước đó!"
            ));
        }
        if ("CANCELLED".equals(currentStatus) && "COMPLETED".equals(newStatus)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Không thể hoàn tất trả hàng cho đơn đã hủy!"
            ));
        }

        jdbcTemplate.update("UPDATE orders SET status = ? WHERE id = ?", newStatus, orderId);

        boolean transactionRecorded = false;
        if (!"COMPLETED".equals(currentStatus) && "COMPLETED".equals(newStatus)) {
            int totalAmount = (existing.get("total_amount") instanceof Number num) ? num.intValue() : 0;
            if (totalAmount > 0) {
                String orderCode = existing.get("order_code") != null
                        ? existing.get("order_code").toString().trim()
                        : ("#" + orderId);
                String customerName = existing.get("customer_name") != null
                        ? existing.get("customer_name").toString().trim()
                        : "Khách hàng";
                String customerPhone = existing.get("customer_phone") != null
                        ? existing.get("customer_phone").toString().trim()
                        : "";

                String orderMarker = "Thu tiền đơn " + orderCode;
                Integer dupTx = jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM transactions WHERE type = 'IN' AND description LIKE ?",
                        Integer.class,
                        orderMarker + "%"
                );
                if (dupTx == null || dupTx == 0) {
                    String transCode = generateSecureCode("THU-", 8);
                    String desc = orderMarker + " - " + customerName
                            + (!customerPhone.isEmpty() ? " (" + customerPhone + ")" : "");
                    if (desc.length() > 300) {
                        desc = desc.substring(0, 300);
                    }
                    jdbcTemplate.update(
                            "INSERT INTO transactions (trans_code, type, amount, description) VALUES (?, 'IN', ?, ?)",
                            transCode, totalAmount, desc
                    );
                }
                transactionRecorded = true;
            }
        }

        TokenStore.SessionUser admin = (TokenStore.SessionUser) request.getAttribute("currentUser");
        auditLogService.logEvent("ORDER_STATUS_CHANGED", admin, String.valueOf(request.getAttribute("resolvedClientIp")),
                "orderId:" + orderId, currentStatus + "->" + newStatus + " txRecorded=" + transactionRecorded);

        return ResponseEntity.ok(Map.of(
                "message", "Đã cập nhật trạng thái!",
                "status", newStatus,
                "transactionRecorded", transactionRecorded
        ));
    }

    // 4. Tiep nhan & chot don tu Lich dat Web vao Kho giat
    // BAO MAT [HIGH-02]: Khoa dong FOR UPDATE trong @Transactional chong Race Condition & ngan STAFF sua/huy don cu!
    @Transactional
    @PutMapping("/{id}/confirm-booking")
    public ResponseEntity<?> confirmWebBooking(
            @PathVariable("id") Long orderId,
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        boolean callerIsAdmin = isAdmin(request);
        var rows = jdbcTemplate.queryForList("SELECT * FROM orders WHERE id = ? FOR UPDATE", orderId);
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
        if (!"CANCELLED".equals(nextStatus) && body.get("total_amount") != null && totalAmount > 0) {
            OrderPriceValidator.PriceCheckResult priceCheck =
                    priceValidator.validateOrderAmount(items, totalAmount, callerIsAdmin, true);
            if (!priceCheck.valid()) {
                return ResponseEntity.badRequest().body(Map.of(
                        "error", Objects.requireNonNullElse(priceCheck.errorMessage(), "Tổng tiền đơn hàng không hợp lệ!")
                ));
            }
            totalAmount = priceCheck.verifiedTotal();
        }

        int updated = jdbcTemplate.update(
                "UPDATE orders SET customer_name = ?, customer_phone = ?, address = ?, items = ?, total_amount = ?, status = ? WHERE id = ? AND status = 'WEB_BOOKING'",
                customerName, customerPhone, address, items, totalAmount, nextStatus, orderId
        );
        if (updated == 0) {
            return ResponseEntity.status(409).body(Map.of(
                    "error", "Lịch hẹn này vừa được nhân viên khác tiếp nhận!"
            ));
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
                "message", "Đã xác nhận tiếp nhận lịch đặt Web vào kho!",
                "id", orderId,
                "status", nextStatus
        ));
    }
}