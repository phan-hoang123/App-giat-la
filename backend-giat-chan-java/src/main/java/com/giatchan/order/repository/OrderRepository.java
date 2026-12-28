package com.giatchan.order.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
@SuppressWarnings("null")
public class OrderRepository {

    private final JdbcTemplate jdbcTemplate;

    public OrderRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> findAllDesc() {
        return jdbcTemplate.queryForList("SELECT * FROM orders ORDER BY created_at DESC");
    }

    public List<Map<String, Object>> findRecentDesc(int limit) {
        return jdbcTemplate.queryForList("SELECT * FROM orders ORDER BY created_at DESC LIMIT ?", limit);
    }

    public int countFiltered(String status, String q) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = buildFilter(where, status, q);
        Integer total = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders" + where, Integer.class, params.toArray());
        return total != null ? total : 0;
    }

    public List<Map<String, Object>> findFilteredPage(String status, String q, int limit, int offset) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = buildFilter(where, status, q);
        params.add(limit);
        params.add(offset);
        return jdbcTemplate.queryForList(
                "SELECT * FROM orders" + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?",
                params.toArray()
        );
    }

    public Optional<Map<String, Object>> findByIdForUpdate(Long orderId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM orders WHERE id = ? FOR UPDATE", orderId);
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public Optional<Map<String, Object>> findSummaryByIdForUpdate(Long orderId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, order_code, customer_name, customer_phone, total_amount, status FROM orders WHERE id = ? FOR UPDATE",
                orderId
        );
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public boolean existsByOrderCode(String orderCode) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE order_code = ?", Integer.class, orderCode);
        return count != null && count > 0;
    }

    public long insert(String orderCode, String customerName, String customerPhone, String address, String items, int totalAmount, String status) {
        String sql = "INSERT INTO orders (order_code, customer_name, customer_phone, address, items, total_amount, status) VALUES (?, ?, ?, ?, ?, ?, ?)";
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, orderCode);
            ps.setString(2, customerName);
            ps.setString(3, customerPhone);
            ps.setString(4, address);
            ps.setString(5, items);
            ps.setInt(6, totalAmount);
            ps.setString(7, status);
            return ps;
        }, keyHolder);
        Number key = keyHolder.getKey();
        return key != null ? key.longValue() : 0L;
    }

    public void updateDetails(Long orderId, String customerName, String customerPhone, String address, String items, int totalAmount) {
        jdbcTemplate.update(
                "UPDATE orders SET customer_name = ?, customer_phone = ?, address = ?, items = ?, total_amount = ? WHERE id = ?",
                customerName, customerPhone, address, items, totalAmount, orderId
        );
    }

    public void deleteActiveOrderById(Long orderId) {
        jdbcTemplate.update("DELETE FROM orders WHERE id = ? AND status NOT IN ('COMPLETED', 'CANCELLED')", orderId);
    }

    public void updateStatus(Long orderId, String newStatus) {
        jdbcTemplate.update("UPDATE orders SET status = ? WHERE id = ?", newStatus, orderId);
    }

    public int confirmWebBookingAtomic(Long orderId, String name, String phone, String address, String items, int totalAmount, String nextStatus) {
        return jdbcTemplate.update(
                "UPDATE orders SET customer_name = ?, customer_phone = ?, address = ?, items = ?, total_amount = ?, status = ? WHERE id = ? AND status = 'WEB_BOOKING'",
                name, phone, address, items, totalAmount, nextStatus, orderId
        );
    }

    public List<Map<String, Object>> trackByPhone(String normPhone) {
        return jdbcTemplate.queryForList(
                "SELECT id, order_code, customer_name, customer_phone, address, items, total_amount, status, created_at " +
                "FROM orders WHERE customer_phone = ? ORDER BY created_at DESC LIMIT 8", normPhone
        );
    }

    public List<Map<String, Object>> trackByOrderCode(String code) {
        return jdbcTemplate.queryForList(
                "SELECT id, order_code, customer_name, customer_phone, address, items, total_amount, status, created_at " +
                "FROM orders WHERE UPPER(order_code) = UPPER(?) ORDER BY created_at DESC LIMIT 5", code
        );
    }

    public int countNonCancelled() {
        Integer n = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE UPPER(IFNULL(status, '')) <> 'CANCELLED'", Integer.class);
        return n != null ? n : 0;
    }

    public int countCompleted() {
        Integer n = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE UPPER(IFNULL(status, '')) = 'COMPLETED'", Integer.class);
        return n != null ? n : 0;
    }

    private List<Object> buildFilter(StringBuilder where, String status, String q) {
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
            for (int i = 0; i < 5; i++) params.add(kw);
        }
        return params;
    }
}
