package com.giatchan.staff.dto;

public final class StaffDtos {
    private StaffDtos() {}

    public record UpsertStaffRequest(String name, String phone, String password, String role) {}
    public record StaffItemResponse(Object id, Object name, String phone, String role, int active) {}
}
