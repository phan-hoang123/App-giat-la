package com.giatchan.common.util;

import java.security.SecureRandom;

public final class CodeGenerator {
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private CodeGenerator() {}

    public static String generate(String prefix, int randomLen) {
        StringBuilder sb = new StringBuilder(prefix);
        for (int i = 0; i < randomLen; i++) {
            sb.append(ALPHABET.charAt(SECURE_RANDOM.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }
}
