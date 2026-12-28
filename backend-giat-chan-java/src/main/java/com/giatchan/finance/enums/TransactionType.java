package com.giatchan.finance.enums;

public enum TransactionType {
    IN, OUT;

    public static boolean isValid(String raw) {
        return IN.name().equals(raw) || OUT.name().equals(raw);
    }
}
