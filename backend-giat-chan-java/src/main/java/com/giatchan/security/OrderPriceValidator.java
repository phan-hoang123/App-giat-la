package com.giatchan.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Kiem chung toan ven don gia & tong tien don hang phia Server doi chieu bang `prices` trong MySQL.
 * Ngan chan tan cong sua gia (Price Tampering) tu Client hoac tai khoan STAFF bi chiem quyen.
 */
@Component
public class OrderPriceValidator {

    private static final Logger auditLog = LoggerFactory.getLogger("SECURITY_AUDIT");
    private static final Pattern QTY_ITEM_PATTERN = Pattern.compile("^(\\d{1,4})\\s+(.+)$");
    private static final int AGENT_DISCOUNT_PER_UNIT = 5000;
    private static final int MAX_ITEM_QTY = 500;
    private static final int MAX_ORDER_TOTAL = 100_000_000;

    private final JdbcTemplate jdbcTemplate;

    public OrderPriceValidator(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public record PriceCheckResult(boolean valid, int verifiedTotal, String errorMessage) {
        public static PriceCheckResult ok(int verifiedTotal) {
            return new PriceCheckResult(true, verifiedTotal, "");
        }

        public static PriceCheckResult fail(String errorMessage) {
            return new PriceCheckResult(false, 0, errorMessage != null ? errorMessage : "Dữ liệu đơn giá không hợp lệ!");
        }
    }

    private String normalizeItemKey(String name) {
        if (name == null) return "";
        return name.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private Map<String, Integer> loadCatalogPrices() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT name, price FROM prices");
        Map<String, Integer> map = new HashMap<>();
        for (Map<String, Object> r : rows) {
            String rawName = r.get("name") != null ? r.get("name").toString().trim() : "";
            String rawPrice = r.get("price") != null ? r.get("price").toString().replaceAll("\\D", "") : "";
            if (rawName.isEmpty() || rawPrice.isEmpty()) continue;
            try {
                int p = Integer.parseInt(rawPrice);
                if (p > 0) {
                    map.putIfAbsent(normalizeItemKey(rawName), p);
                }
            } catch (NumberFormatException ignored) {
            }
        }
        // Dong bo bi danh hien thi tren WebDoanhNghiep ('Đệm trải giường dày' <-> 'Đệm trải dường')
        Integer demDayPrice = map.get(normalizeItemKey("Đệm trải dường"));
        if (demDayPrice != null) {
            map.putIfAbsent(normalizeItemKey("Đệm trải giường dày"), demDayPrice);
        }
        return map;
    }

    private String extractMainSummaryLine(String rawItems) {
        if (rawItems == null || rawItems.isBlank()) return "";
        String firstLine = rawItems.split("[\\r\\n]+")[0].trim();
        firstLine = firstLine.replaceAll("^\\[(?:KHÁCH LẺ|ĐIỂM THU|WEB ĐẶT LỊCH|WEB)\\]\\s*", "").trim();
        int pipeIdx = firstLine.indexOf("| Hẹn lấy:");
        if (pipeIdx >= 0) firstLine = firstLine.substring(0, pipeIdx).trim();
        firstLine = firstLine.split("\\s*(?:-\\s*Ghi chú(?: chung)?:|📝\\s*Ghi chú(?: chung)?:|📦\\s*Chi tiết lô:|\\?\\s*Chi tiết lô:)\\s*")[0].trim();
        return firstLine;
    }

    /**
     * Tinh toan uoc tinh an toan cho API cong khai POST /api/public/bookings:
     * - Neu khach chon dung cac mon + so luong trong bang gia -> tu tinh lai 100% tren Server, bo qua estimate tu Client.
     * - Neu khach chi chon nhom dich vu chung -> ep estimate = 0 ("Xac nhan khi can do").
     */
    public int computeVerifiedPublicEstimate(String servicesText, int clientEstimate) {
        String clean = extractMainSummaryLine(servicesText);
        if (clean.isEmpty()) return 0;

        Map<String, Integer> catalog = loadCatalogPrices();
        if (catalog.isEmpty()) {
            return Math.max(0, Math.min(clientEstimate, 50_000_000));
        }

        String[] parts = clean.split("\\s*\\+\\s*");
        long serverTotal = 0;
        int matchedCount = 0;

        for (String part : parts) {
            String token = part.trim();
            if (token.isEmpty()) continue;
            Matcher m = QTY_ITEM_PATTERN.matcher(token);
            if (!m.matches()) {
                // Khong phai dinh dang "<so luong> <ten mon>" -> la ten nhom dich vu chung
                return 0;
            }
            int qty = Integer.parseInt(m.group(1));
            if (qty <= 0 || qty > MAX_ITEM_QTY) {
                return 0;
            }
            Integer unitPrice = catalog.get(normalizeItemKey(m.group(2)));
            if (unitPrice == null) {
                return 0;
            }
            serverTotal += (long) qty * unitPrice;
            matchedCount++;
        }

        if (matchedCount == 0 || serverTotal <= 0) {
            return 0;
        }
        int capped = (int) Math.min(serverTotal, 50_000_000L);
        if (clientEstimate > 0 && clientEstimate != capped) {
            auditLog.warn("[PUBLIC_PRICE_OVERRIDE] Overrode tampered public estimate client={} -> server={} items='{}'",
                    clientEstimate, capped, clean);
        }
        return capped;
    }

    /**
     * Kiem chung tong tien don hang khi STAFF / ADMIN tao hoac sua don:
     * - Doi chieu tung mon "<qty> <name>" voi bang `prices` trong MySQL.
     * - Cho phep gia le chuan (`sum(qty * price)`) hoac gia chiet khau Dai ly (`sum(qty * max(0, price - 5000))` cho [ĐIỂM THU]).
     * - Chan STAFF tu che ten mon ngoai bang gia hoac sua gia thap/cao bat thuong.
     */
    public PriceCheckResult validateOrderAmount(String rawItems, int clientTotal, boolean isAdmin, boolean allowZeroWhenUnweighed) {
        if (allowZeroWhenUnweighed && clientTotal == 0) {
            return PriceCheckResult.ok(0);
        }
        if (clientTotal <= 0 || clientTotal > MAX_ORDER_TOTAL) {
            return PriceCheckResult.fail("Tổng tiền đơn hàng không hợp lệ!");
        }

        Map<String, Integer> catalog = loadCatalogPrices();
        if (catalog.isEmpty()) {
            return PriceCheckResult.ok(clientTotal);
        }

        boolean isAgentOrder = rawItems != null && rawItems.contains("[ĐIỂM THU]");
        String summaryLine = extractMainSummaryLine(rawItems);
        if (summaryLine.isEmpty()) {
            return PriceCheckResult.fail("Chi tiết dịch vụ giặt không được để trống!");
        }

        String[] parts = summaryLine.split("\\s*\\+\\s*");
        long retailTotal = 0;
        long agentTotal = 0;
        boolean allMatchedCatalog = true;
        int parsedSegments = 0;

        for (String part : parts) {
            String token = part.trim();
            if (token.isEmpty()) continue;
            parsedSegments++;

            Matcher m = QTY_ITEM_PATTERN.matcher(token);
            if (!m.matches()) {
                allMatchedCatalog = false;
                break;
            }
            int qty = Integer.parseInt(m.group(1));
            if (qty <= 0 || qty > MAX_ITEM_QTY) {
                return PriceCheckResult.fail("Số lượng mỗi món phải nằm trong khoảng 1 – " + MAX_ITEM_QTY + "!");
            }
            Integer unitPrice = catalog.get(normalizeItemKey(m.group(2)));
            if (unitPrice == null) {
                allMatchedCatalog = false;
                break;
            }
            retailTotal += (long) qty * unitPrice;
            agentTotal += (long) qty * Math.max(0, unitPrice - AGENT_DISCOUNT_PER_UNIT);
        }

        if (parsedSegments == 0) {
            return PriceCheckResult.fail("Chi tiết dịch vụ giặt không được để trống!");
        }

        if (allMatchedCatalog) {
            if (retailTotal > MAX_ORDER_TOTAL) {
                return PriceCheckResult.fail("Tổng tiền đơn hàng vượt ngưỡng tối đa cho phép!");
            }
            boolean matchesRetail = clientTotal == (int) retailTotal;
            boolean matchesAgent = isAgentOrder && clientTotal == (int) agentTotal && agentTotal > 0;

            if (matchesRetail || matchesAgent) {
                return PriceCheckResult.ok(clientTotal);
            }

            // Neu ADMIN chu dong dieu chinh gia tay tren confirm-booking, cho phep nhung ghi Audit Log
            if (isAdmin && allowZeroWhenUnweighed) {
                auditLog.info("[ADMIN_CUSTOM_PRICE] Admin set custom total={} (catalogRetail={}) for items='{}'",
                        clientTotal, retailTotal, summaryLine);
                return PriceCheckResult.ok(clientTotal);
            }

            auditLog.warn("[ORDER_PRICE_TAMPER] Rejected mismatched total={} (expected retail={} / agent={}) items='{}'",
                    clientTotal, retailTotal, agentTotal, summaryLine);
            return PriceCheckResult.fail("Tổng tiền không khớp với đơn giá niêm yết trong hệ thống (" + retailTotal + "đ)!");
        }

        // Neu chuoi mon khong khop danh muc bang gia: chi ADMIN (VD chot don Web mo ta tu do) moi duoc phep nhap gia tay
        if (!isAdmin) {
            auditLog.warn("[STAFF_UNLISTED_ITEM] Rejected non-catalog order items='{}' total={}", summaryLine, clientTotal);
            return PriceCheckResult.fail("Nhân viên (STAFF) chỉ được phép tạo đơn theo đúng danh mục sản phẩm và bảng giá niêm yết!");
        }

        return PriceCheckResult.ok(clientTotal);
    }
}
