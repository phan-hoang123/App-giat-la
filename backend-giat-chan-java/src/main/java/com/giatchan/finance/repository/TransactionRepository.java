package com.giatchan.finance.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Repository
@SuppressWarnings("null")
public class TransactionRepository {
    private final JdbcTemplate jdbcTemplate;

    public TransactionRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> findTodayShiftIn() {
        return jdbcTemplate.queryForList(
                "SELECT id, trans_code, type, amount, description, created_at FROM transactions " +
                "WHERE type = 'IN' AND DATE(created_at) = CURDATE() ORDER BY created_at DESC"
        );
    }

    public List<Map<String, Object>> findAllDesc() {
        return jdbcTemplate.queryForList("SELECT * FROM transactions ORDER BY created_at DESC");
    }

    public int countFiltered(String type, String keyword) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = buildFilter(where, type, keyword);
        Integer total = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM transactions" + where, Integer.class, params.toArray());
        return total != null ? total : 0;
    }

    public List<Map<String, Object>> findFilteredPage(String type, String keyword, int limit, int offset) {
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        List<Object> params = buildFilter(where, type, keyword);
        params.add(limit);
        params.add(offset);
        return jdbcTemplate.queryForList(
                "SELECT * FROM transactions" + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?",
                params.toArray()
        );
    }

    public boolean existsOrderIncomeByPrefix(String orderPrefix) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM transactions WHERE type = 'IN' AND description LIKE ?",
                Integer.class, orderPrefix + "%"
        );
        return count != null && count > 0;
    }

    public void insert(String transCode, String type, int amount, String description) {
        jdbcTemplate.update(
                "INSERT INTO transactions (trans_code, type, amount, description) VALUES (?, ?, ?, ?)",
                transCode, type, amount, description
        );
    }

    private List<Object> buildFilter(StringBuilder where, String type, String q) {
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
        return params;
    }
}
