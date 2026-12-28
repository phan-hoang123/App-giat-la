package com.giatchan.inventory.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

@Repository
@SuppressWarnings("null")
public class InventoryRepository {
    private final JdbcTemplate jdbcTemplate;

    public InventoryRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> findAll() {
        return jdbcTemplate.queryForList("SELECT * FROM inventory");
    }

    public int restock(Long id, int added) {
        return jdbcTemplate.update("UPDATE inventory SET stock = stock + ? WHERE id = ?", added, id);
    }

    public int consumeOne(Long id) {
        return jdbcTemplate.update("UPDATE inventory SET stock = GREATEST(stock - 1, 0) WHERE id = ?", id);
    }
}
