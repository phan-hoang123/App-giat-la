package com.giatchan.common.util;

public final class PhoneAndPiiUtils {
    private PhoneAndPiiUtils() {}

    public static String trimOrEmpty(String raw) {
        return raw == null ? "" : raw.trim();
    }

    public static String normalizePhone(String raw) {
        if (raw == null) return "";
        String cleaned = raw.replaceAll("[\\s.\\-()]", "").trim();
        if (cleaned.startsWith("+84")) {
            cleaned = "0" + cleaned.substring(3);
        } else if (cleaned.startsWith("84") && cleaned.length() == 11) {
            cleaned = "0" + cleaned.substring(2);
        }
        return cleaned;
    }

    public static boolean isValidVnPhone(String phone) {
        return phone != null && phone.matches("^0\\d{8,10}$");
    }

    public static String formatIsoDate(String iso) {
        if (iso == null || iso.isBlank()) return "";
        String[] parts = iso.trim().split("-");
        return parts.length == 3 ? (parts[2] + "/" + parts[1] + "/" + parts[0]) : iso.trim();
    }

    public static String maskName(String rawName) {
        if (rawName == null || rawName.isBlank()) return "Khách hàng";
        String[] parts = rawName.trim().split("\\s+");
        if (parts.length == 1) {
            String w = parts[0];
            return w.length() <= 2 ? (w.charAt(0) + "***") : (w.substring(0, 2) + "***");
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length - 1; i++) {
            String p = parts[i];
            sb.append(p.isEmpty() ? "*" : p.charAt(0)).append("*** ");
        }
        sb.append(parts[parts.length - 1]);
        return sb.toString();
    }

    public static String maskPhone(String rawPhone) {
        String p = normalizePhone(rawPhone);
        if (p.isEmpty()) return "---";
        if (p.length() < 7) return "***";
        return p.substring(0, 3) + "****" + p.substring(p.length() - 3);
    }

    public static String maskStaffPhone(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) return "---";
        String clean = rawPhone.trim();
        if (clean.length() < 7) return "***";
        return clean.substring(0, 3) + "****" + clean.substring(clean.length() - 3);
    }

    public static String maskAddress(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) return "---";
        String trimmed = rawAddress.trim();
        if (trimmed.toLowerCase().contains("mang tới")) {
            return "Khách / Điểm thu mang tới tiệm";
        }
        if (trimmed.contains(",")) {
            String[] segments = trimmed.split(",");
            String area = segments[segments.length - 1].trim();
            return area.isEmpty() ? "***" : "***, " + area;
        }
        String[] words = trimmed.split("\\s+");
        if (words.length <= 2) return trimmed;
        return "*** " + words[words.length - 2] + " " + words[words.length - 1];
    }

    public static String sanitizePublicItems(String rawItems) {
        if (rawItems == null || rawItems.isBlank()) return "Giặt chăn & chăm sóc vải";
        String firstLine = rawItems.split("[\\r\\n]+")[0].trim();
        String withoutBatch = firstLine.split("\\?\\s*Chi tiết lô:")[0].trim();
        String withoutPrivateNote = withoutBatch
                .split("\\s*(?:-\\s*Ghi chú:|📝\\s*Ghi chú:|\\?\\s*Ghi chú:)\\s*")[0].trim();
        return withoutPrivateNote.isEmpty() ? "Giặt chăn & chăm sóc vải" : withoutPrivateNote;
    }
}
