package com.giatchan.finance.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

@Repository
@SuppressWarnings("null")
public class PriceRepository {
    private final JdbcTemplate jdbcTemplate;

    public PriceRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> findAll() {
        return jdbcTemplate.queryForList("SELECT * FROM prices");
    }

    public List<Map<String, Object>> findPublicPricesOrderById() {
        return jdbcTemplate.queryForList("SELECT id, name, price FROM prices ORDER BY id ASC");
    }

    public int countAll() {
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM prices", Integer.class);
        return count != null ? count : 0;
    }

    public void deleteAll() {
        jdbcTemplate.update("DELETE FROM prices");
    }

    public void insert(String name, String price) {
        jdbcTemplate.update("INSERT INTO prices (name, price) VALUES (?, ?)", name, price);
    }
}
