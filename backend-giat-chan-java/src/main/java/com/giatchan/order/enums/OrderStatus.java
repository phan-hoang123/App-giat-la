package com.giatchan.order.enums;

import java.util.Set;

public enum OrderStatus {
    WEB_BOOKING, NEED_PICKUP, PROCESSING, COMPLETED, CANCELLED;

    private static final Set<String> ALL_NAMES = Set.of(
            "WEB_BOOKING", "NEED_PICKUP", "PROCESSING", "COMPLETED", "CANCELLED"
    );

    public static boolean isValid(String status) {
        return status != null && ALL_NAMES.contains(status);
    }
}
