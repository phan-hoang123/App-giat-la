package com.giatchan.auth.enums;

public enum UserRole {
    ADMIN, STAFF;

    public static String normalize(Object raw) {
        if (raw == null) return STAFF.name();
        String upper = raw.toString().trim().toUpperCase();
        return ADMIN.name().equals(upper) ? ADMIN.name() : STAFF.name();
    }
}
