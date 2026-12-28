package com.giatchan.customer.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.List;
import java.util.Map;

@Repository
@SuppressWarnings("null")
public class AddressRepository {

    private final JdbcTemplate jdbcTemplate;

    public AddressRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> findByPhoneLimit10(String phone) {
        return jdbcTemplate.queryForList(
                "SELECT id, address_text AS text FROM saved_addresses WHERE phone = ? ORDER BY id DESC LIMIT 10", phone);
    }

    public List<Map<String, Object>> findAllDesc() {
        return jdbcTemplate.queryForList("SELECT phone, address_text FROM saved_addresses ORDER BY id DESC");
    }

    public boolean exists(String phone, String text) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM saved_addresses WHERE phone = ? AND address_text = ?",
                Integer.class, phone, text
        );
        return count != null && count > 0;
    }

    public String insertReturningId(String phone, String text) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO saved_addresses (phone, address_text) VALUES (?, ?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, phone);
            ps.setString(2, text);
            return ps;
        }, keyHolder);
        Number key = keyHolder.getKey();
        return key != null ? key.toString() : "0";
    }

    public void saveIfNotExists(String phone, String address) {
        if (phone == null || phone.isBlank() || address == null || address.isBlank()) return;
        if (!exists(phone, address)) {
            jdbcTemplate.update("INSERT INTO saved_addresses (phone, address_text) VALUES (?, ?)", phone, address);
        }
    }
}
