package com.giatchan.auth.dto;

public final class AuthDtos {
    private AuthDtos() {}

    public record LoginRequest(String phone, String password) {}
    public record ChangePasswordRequest(String oldPassword, String newPassword) {}
    public record RegisterRequest(String phone, String name, String password, String role) {}
    public record UserProfile(Long id, String name, String phone, String role) {}
}
