package com.giatchan.auth.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
@SuppressWarnings("null")
public class UserRepository {

    private final JdbcTemplate jdbcTemplate;

    public UserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Optional<Map<String, Object>> findByPhone(String phone) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM users WHERE phone = ?", phone);
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public Optional<Map<String, Object>> findPasswordRowById(Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT password FROM users WHERE id = ?", id);
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public boolean existsByPhone(String phone) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT id FROM users WHERE phone = ?", phone);
        return !rows.isEmpty();
    }

    public List<Map<String, Object>> findAllStaffOrderById() {
        return jdbcTemplate.queryForList(
                "SELECT id, phone, name, UPPER(IFNULL(role, 'STAFF')) AS role, created_at FROM users ORDER BY id ASC"
        );
    }

    public void insert(String phone, String name, String hashedPassword, String role) {
        jdbcTemplate.update(
                "INSERT INTO users (phone, name, password, role) VALUES (?, ?, ?, ?)",
                phone, name, hashedPassword, role
        );
    }

    public void updatePasswordById(Long id, String hashedPassword) {
        jdbcTemplate.update("UPDATE users SET password = ? WHERE id = ?", hashedPassword, id);
    }

    public void updateByPhone(String phone, String name, String hashedPassword, String role) {
        jdbcTemplate.update(
                "UPDATE users SET name = ?, password = ?, role = ? WHERE phone = ?",
                name, hashedPassword, role, phone
        );
    }

    public int toggleRoleById(Long userId) {
        return jdbcTemplate.update(
                "UPDATE users SET role = CASE WHEN UPPER(IFNULL(role, 'STAFF')) = 'ADMIN' THEN 'STAFF' ELSE 'ADMIN' END WHERE id = ?",
                userId
        );
    }
}
