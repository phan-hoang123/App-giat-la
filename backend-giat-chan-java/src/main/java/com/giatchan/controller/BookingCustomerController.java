package com.giatchan.controller;

import com.giatchan.security.OrderPriceValidator;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequestMapping("/api")
@SuppressWarnings("null")
public class BookingCustomerController {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final JdbcTemplate jdbcTemplate;
    private final OrderPriceValidator priceValidator;

    public BookingCustomerController(JdbcTemplate jdbcTemplate, OrderPriceValidator priceValidator) {
        this.jdbcTemplate = jdbcTemplate;
        this.priceValidator = priceValidator;
    }

    private String normalizePhone(String raw) {
        if (raw == null) return "";
        String cleaned = raw.replaceAll("[\\s.\\-()]", "").trim();
        if (cleaned.startsWith("+84")) {
            cleaned = "0" + cleaned.substring(3);
        } else if (cleaned.startsWith("84") && cleaned.length() == 11) {
            cleaned = "0" + cleaned.substring(2);
        }
        return cleaned;
    }

    private String formatIsoDate(String iso) {
        if (iso == null || iso.isBlank()) return "";
        String[] parts = iso.trim().split("-");
        if (parts.length == 3) {
            return parts[2] + "/" + parts[1] + "/" + parts[0];
        }
        return iso.trim();
    }

    // --- Cac ham che thong tin ca nhan (PII Masking) cho API tra cuu cong khai ---
    private String maskName(String rawName) {
        if (rawName == null || rawName.isBlank()) return "Khách hàng";
        String[] parts = rawName.trim().split("\\s+");
        if (parts.length == 1) {
            String w = parts[0];
            if (w.length() <= 2) return w.charAt(0) + "***";
            return w.substring(0, 2) + "***";
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length - 1; i++) {
            String p = parts[i];
            sb.append(p.isEmpty() ? "*" : p.charAt(0)).append("*** ");
        }
        sb.append(parts[parts.length - 1]);
        return sb.toString();
    }

    private String maskPhone(String rawPhone) {
        String p = normalizePhone(rawPhone);
        if (p.isEmpty()) return "---";
        if (p.length() < 7) return "***";
        return p.substring(0, 3) + "****" + p.substring(p.length() - 3);
    }

    private String maskAddress(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) return "---";
        String trimmed = rawAddress.trim();
        String lower = trimmed.toLowerCase();
        if (lower.contains("mang tới")) {
            return "Khách / Điểm thu mang tới tiệm";
        }
        if (trimmed.contains(",")) {
            String[] segments = trimmed.split(",");
            String area = segments[segments.length - 1].trim();
            return area.isEmpty() ? "***" : "***, " + area;
        }
        String[] words = trimmed.split("\\s+");
        if (words.length <= 2) {
            return trimmed;
        }
        return "*** " + words[words.length - 2] + " " + words[words.length - 1];
    }

    private String sanitizePublicItems(String rawItems) {
        if (rawItems == null || rawItems.isBlank()) return "Giặt chăn & chăm sóc vải";
        String firstLine = rawItems.split("[\\r\\n]+")[0].trim();
        // Cat bo phan ghi chu rieng tu hoac chi tiet lo dai ly tren ket qua cong khai
        String withoutBatch = firstLine.split("\\?\\s*Chi tiết lô:")[0].trim();
        String withoutPrivateNote = withoutBatch.split("\\s*(?:-\\s*Ghi chú:|📝\\s*Ghi chú:|\\?\\s*Ghi chú:)\\s*")[0].trim();
        return withoutPrivateNote.isEmpty() ? "Giặt chăn & chăm sóc vải" : withoutPrivateNote;
    }

    private String randomWebCodeCandidate() {
        StringBuilder sb = new StringBuilder("TD-");
        for (int i = 0; i < 8; i++) {
            sb.append(CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(CODE_ALPHABET.length())));
        }
        return sb.toString();
    }

    private String generateUniqueWebCode() {
        for (int attempt = 0; attempt < 5; attempt++) {
            String candidate = randomWebCodeCandidate();
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM orders WHERE order_code = ?",
                    Integer.class, candidate
            );
            if (count == null || count == 0) {
                return candidate;
            }
        }
        return randomWebCodeCandidate();
    }

    // 1. API CONG KHAI: Khach hang dat lich lay do tu Web gioi thieu doanh nghiep
    @Transactional
    @PostMapping("/public/bookings")
    public ResponseEntity<?> createPublicBooking(@RequestBody Map<String, Object> body) {
        // Bay chong bot tu dong (Honeypot): nguoi that khong bao gio dien truong an nay
        String honeypot = body.get("website_url") != null ? body.get("website_url").toString().trim() : "";
        if (!honeypot.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Yêu cầu không hợp lệ!"));
        }

        String customerName = body.get("customer_name") != null
                ? body.get("customer_name").toString().trim()
                : (body.get("name") != null ? body.get("name").toString().trim() : "");
        String rawPhone = body.get("customer_phone") != null
                ? body.get("customer_phone").toString()
                : (body.get("phone") != null ? body.get("phone").toString() : "");
        String customerPhone = normalizePhone(rawPhone);

        String district = body.get("district") != null ? body.get("district").toString().trim() : "";
        String rawAddress = body.get("address") != null ? body.get("address").toString().trim() : "";
        String pickupDate = body.get("pickup_date") != null
                ? body.get("pickup_date").toString().trim()
                : (body.get("date") != null ? body.get("date").toString().trim() : "");
        String pickupSlot = body.get("pickup_slot") != null
                ? body.get("pickup_slot").toString().trim()
                : (body.get("slot") != null ? body.get("slot").toString().trim() : "");
        String note = body.get("note") != null ? body.get("note").toString().trim() : "";

        String servicesText = "";
        Object rawServices = body.get("services");
        if (rawServices instanceof List<?> list) {
            List<String> names = new ArrayList<>();
            for (Object s : list) {
                if (s != null && !s.toString().trim().isEmpty()) {
                    names.add(s.toString().trim());
                    if (names.size() >= 15) break;
                }
            }
            servicesText = String.join(", ", names);
        } else if (rawServices != null) {
            servicesText = rawServices.toString().trim();
        }

        if (customerName.length() < 2 || customerName.length() > 80) {
            return ResponseEntity.badRequest().body(Map.of("error", "Họ tên khách hàng phải từ 2 đến 80 ký tự!"));
        }
        if (!customerPhone.matches("^0\\d{8,10}$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Số điện thoại chưa đúng định dạng!"));
        }
        if (rawAddress.length() < 2 || rawAddress.length() > 220 || district.length() > 80) {
            return ResponseEntity.badRequest().body(Map.of("error", "Địa chỉ lấy đồ không hợp lệ (2–220 ký tự)!"));
        }
        if (pickupDate.length() > 20 || pickupSlot.length() > 30 || note.length() > 300 || servicesText.length() > 350) {
            return ResponseEntity.badRequest().body(Map.of("error", "Nội dung lịch hẹn vượt quá độ dài cho phép!"));
        }
        if (servicesText.isEmpty()) {
            servicesText = "Giặt chăn & chăm sóc vải";
        }

        int clientEstimate = 0;
        if (body.get("estimate") != null && !body.get("estimate").toString().isBlank()) {
            try {
                int parsed = (int) Math.round(Double.parseDouble(body.get("estimate").toString().trim()));
                clientEstimate = Math.max(0, Math.min(parsed, 50_000_000));
            } catch (Exception ignored) {
                clientEstimate = 0;
            }
        }
        // Tu tinh lai don gia phia Server doi chieu MySQL `prices`, chong gia mao estimate tu Client cong khai
        int estimate = priceValidator.computeVerifiedPublicEstimate(servicesText, clientEstimate);

        String fullAddress = rawAddress;
        if (!district.isEmpty() && !rawAddress.toLowerCase().contains(district.toLowerCase())) {
            fullAddress = rawAddress + ", " + district;
        }

        StringBuilder itemsBuilder = new StringBuilder("[WEB ĐẶT LỊCH] ").append(servicesText);
        List<String> scheduleParts = new ArrayList<>();
        if (!pickupSlot.isEmpty()) scheduleParts.add(pickupSlot);
        if (!pickupDate.isEmpty()) scheduleParts.add(formatIsoDate(pickupDate));
        if (!scheduleParts.isEmpty()) {
            itemsBuilder.append(" | Hẹn lấy: ").append(String.join(" · ", scheduleParts));
        }
        if (!note.isEmpty()) {
            itemsBuilder.append(" - Ghi chú: ").append(note);
        }
        String itemsFormatted = itemsBuilder.toString();

        String requestedCode = body.get("order_code") != null ? body.get("order_code").toString().trim().toUpperCase() : "";
        String orderCode;
        if (requestedCode.matches("^TD-[A-Z2-9]{8,14}$")) {
            Integer dup = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM orders WHERE order_code = ?",
                    Integer.class, requestedCode
            );
            orderCode = (dup == null || dup == 0) ? requestedCode : generateUniqueWebCode();
        } else {
            orderCode = generateUniqueWebCode();
        }

        final String finalCode = orderCode;
        final String finalAddress = fullAddress;
        final int finalEstimate = estimate;

        String sql = "INSERT INTO orders (order_code, customer_name, customer_phone, address, items, total_amount, status) " +
                "VALUES (?, ?, ?, ?, ?, ?, 'WEB_BOOKING')";

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, finalCode);
            ps.setString(2, customerName);
            ps.setString(3, customerPhone);
            ps.setString(4, finalAddress);
            ps.setString(5, itemsFormatted);
            ps.setInt(6, finalEstimate);
            return ps;
        }, keyHolder);

        Integer existingAddr = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM saved_addresses WHERE phone = ? AND address_text = ?",
                Integer.class, customerPhone, fullAddress
        );
        if (existingAddr == null || existingAddr == 0) {
            jdbcTemplate.update(
                    "INSERT INTO saved_addresses (phone, address_text) VALUES (?, ?)",
                    customerPhone, fullAddress
            );
        }

        Number generatedKey = keyHolder.getKey();
        long newId = generatedKey != null ? generatedKey.longValue() : 0L;
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("message", "Đặt lịch thành công!");
        resp.put("id", newId);
        resp.put("order_code", finalCode);
        resp.put("status", "WEB_BOOKING");
        resp.put("customer_name", maskName(customerName));
        resp.put("customer_phone", maskPhone(customerPhone));
        resp.put("address", maskAddress(fullAddress));
        resp.put("items", sanitizePublicItems(itemsFormatted));
        resp.put("total_amount", finalEstimate);
        resp.put("created_at", LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME));
        return ResponseEntity.ok(resp);
    }

    // 2. API CONG KHAI: Khach hang tra cuu tien do don giat (DA BAO MAT CHE THONG TIN CA NHAN [HIGH-01])
    @GetMapping("/public/bookings/track")
    public ResponseEntity<?> trackBooking(@RequestParam("q") String q) {
        if (q == null || q.trim().length() < 4 || q.trim().length() > 25) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Vui lòng nhập đầy đủ Số điện thoại (10 số) hoặc Mã đơn (VD: TD-xxxx, DHxxxxxx)!"
            ));
        }

        String cleanQ = q.trim();
        String normPhone = normalizePhone(cleanQ);
        boolean isFullPhone = normPhone.matches("^0\\d{8,10}$");
        boolean isOrderCode = cleanQ.matches("^[A-Za-z0-9\\-]{5,20}$");

        if (!isFullPhone && !isOrderCode) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Vui lòng nhập đúng định dạng Số điện thoại hoặc Mã lịch hẹn!"
            ));
        }

        List<Map<String, Object>> rows;
        if (isFullPhone) {
            rows = jdbcTemplate.queryForList(
                    "SELECT id, order_code, customer_name, customer_phone, address, items, total_amount, status, created_at " +
                    "FROM orders WHERE customer_phone = ? ORDER BY created_at DESC LIMIT 8",
                    normPhone
            );
        } else {
            rows = jdbcTemplate.queryForList(
                    "SELECT id, order_code, customer_name, customer_phone, address, items, total_amount, status, created_at " +
                    "FROM orders WHERE UPPER(order_code) = UPPER(?) ORDER BY created_at DESC LIMIT 5",
                    cleanQ
            );
        }

        List<Map<String, Object>> safeRows = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> masked = new LinkedHashMap<>();
            masked.put("id", row.get("id"));
            masked.put("order_code", row.get("order_code"));
            masked.put("customer_name", maskName(String.valueOf(row.getOrDefault("customer_name", ""))));
            masked.put("customer_phone", maskPhone(String.valueOf(row.getOrDefault("customer_phone", ""))));
            masked.put("address", maskAddress(row.get("address") != null ? row.get("address").toString() : ""));
            masked.put("items", sanitizePublicItems(row.get("items") != null ? row.get("items").toString() : ""));
            masked.put("total_amount", row.get("total_amount"));
            masked.put("status", row.get("status"));
            masked.put("created_at", row.get("created_at"));
            safeRows.add(masked);
        }
        return ResponseEntity.ok(safeRows);
    }

    // 3. API CONG KHAI: Bang gia niem yet tu MySQL
    @GetMapping("/public/prices")
    public ResponseEntity<?> getPublicPrices() {
        return ResponseEntity.ok(jdbcTemplate.queryForList("SELECT id, name, price FROM prices ORDER BY id ASC"));
    }

    // 3b. API CONG KHAI: Thong ke tong quan thuc te tu MySQL (khong lo thong tin ca nhan)
    @GetMapping("/public/summary")
    public ResponseEntity<?> getPublicSummary() {
        Integer totalOrders = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE UPPER(IFNULL(status, '')) <> 'CANCELLED'",
                Integer.class
        );
        Integer completedOrders = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM orders WHERE UPPER(IFNULL(status, '')) = 'COMPLETED'",
                Integer.class
        );
        Integer totalServices = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM prices",
                Integer.class
        );
        return ResponseEntity.ok(Map.of(
                "totalOrders", totalOrders != null ? totalOrders : 0,
                "completedOrders", completedOrders != null ? completedOrders : 0,
                "totalServices", totalServices != null ? totalServices : 0
        ));
    }

    // 4. API QUAN LY KHACH HANG CRM & THONG KE DAT LICH WEB (STAFF & ADMIN — Yeu cau Bearer Token; thu hep tong chi tieu nhay cam neu la STAFF)
    @GetMapping("/customers")
    public ResponseEntity<?> getCustomersSummary(HttpServletRequest request) {
        Object attr = request.getAttribute("currentUser");
        boolean callerIsAdmin = attr instanceof TokenStore.SessionUser u && "ADMIN".equalsIgnoreCase(u.role());
        List<Map<String, Object>> orders = jdbcTemplate.queryForList(
                "SELECT * FROM orders ORDER BY created_at DESC"
        );
        List<Map<String, Object>> savedAddresses = jdbcTemplate.queryForList(
                "SELECT phone, address_text FROM saved_addresses ORDER BY id DESC"
        );

        Map<String, List<String>> phoneAddrBook = new HashMap<>();
        for (Map<String, Object> row : savedAddresses) {
            String ph = normalizePhone(String.valueOf(row.getOrDefault("phone", "")));
            String addr = String.valueOf(row.getOrDefault("address_text", "")).trim();
            if (!ph.isEmpty() && !addr.isEmpty()) {
                phoneAddrBook.computeIfAbsent(ph, k -> new ArrayList<>());
                if (!phoneAddrBook.get(ph).contains(addr)) {
                    phoneAddrBook.get(ph).add(addr);
                }
            }
        }

        Map<String, Map<String, Object>> customerMap = new LinkedHashMap<>();
        int totalWebBookings = 0;
        int pendingWebBookings = 0;

        for (Map<String, Object> o : orders) {
            String name = String.valueOf(o.getOrDefault("customer_name", "Khách lẻ")).trim();
            String phone = normalizePhone(String.valueOf(o.getOrDefault("customer_phone", "")));
            String address = o.get("address") != null ? o.get("address").toString().trim() : "";
            String items = o.get("items") != null ? o.get("items").toString() : "";
            String code = o.get("order_code") != null ? o.get("order_code").toString() : "";
            String status = o.get("status") != null ? o.get("status").toString().toUpperCase() : "NEED_PICKUP";
            int amount = (o.get("total_amount") instanceof Number n) ? n.intValue() : 0;
            Object createdAt = o.get("created_at");

            boolean isWeb = "WEB_BOOKING".equals(status)
                    || items.contains("[WEB")
                    || code.toUpperCase().startsWith("TD-")
                    || code.toUpperCase().startsWith("WEB-")
                    || code.toUpperCase().startsWith("AURA-");
            boolean isAgent = items.contains("[ĐIỂM THU]");

            if (isWeb) {
                totalWebBookings++;
                if ("WEB_BOOKING".equals(status)) {
                    pendingWebBookings++;
                }
            }

            String key = !phone.isEmpty() ? phone : ("NAME:" + name.toLowerCase());
            Map<String, Object> cus = customerMap.get(key);
            if (cus == null) {
                cus = new LinkedHashMap<>();
                cus.put("key", key);
                cus.put("name", name);
                cus.put("phone", phone);
                cus.put("address", address);
                List<String> addrList = new ArrayList<>();
                if (!address.isEmpty()) addrList.add(address);
                if (!phone.isEmpty() && phoneAddrBook.containsKey(phone)) {
                    for (String a : phoneAddrBook.get(phone)) {
                        if (!addrList.contains(a)) addrList.add(a);
                    }
                }
                cus.put("addresses", addrList);
                cus.put("totalOrders", 0);
                cus.put("webBookingsCount", 0);
                cus.put("pendingWebBookings", 0);
                cus.put("completedOrders", 0);
                cus.put("totalSpent", 0);
                cus.put("isAgent", false);
                cus.put("isWebCustomer", false);
                cus.put("lastOrderAt", createdAt);
                customerMap.put(key, cus);
            }

            if (!"CANCELLED".equals(status)) {
                cus.put("totalOrders", ((int) cus.get("totalOrders")) + 1);
                cus.put("totalSpent", ((int) cus.get("totalSpent")) + amount);
            }
            if ("COMPLETED".equals(status)) {
                cus.put("completedOrders", ((int) cus.get("completedOrders")) + 1);
            }
            if (isWeb) {
                cus.put("isWebCustomer", true);
                cus.put("webBookingsCount", ((int) cus.get("webBookingsCount")) + 1);
                if ("WEB_BOOKING".equals(status)) {
                    cus.put("pendingWebBookings", ((int) cus.get("pendingWebBookings")) + 1);
                }
            }
            if (isAgent) {
                cus.put("isAgent", true);
            }
            if ((cus.get("address") == null || cus.get("address").toString().isEmpty()) && !address.isEmpty()) {
                cus.put("address", address);
            }
            @SuppressWarnings("unchecked")
            List<String> addrs = (List<String>) cus.get("addresses");
            if (!address.isEmpty() && !addrs.contains(address)) {
                addrs.add(address);
            }
        }

        List<Map<String, Object>> customers = new ArrayList<>(customerMap.values());
        for (Map<String, Object> c : customers) {
            int spent = (int) c.get("totalSpent");
            int count = (int) c.get("totalOrders");
            boolean isAgent = (boolean) c.get("isAgent");
            boolean isVip = !isAgent && (spent >= 1000000 || count >= 5);
            c.put("isVip", isVip);
            if (!callerIsAdmin) {
                // STAFF chi can danh ba lien he & phan loai VIP/Dai ly, khong lo doanh so tich luy toan tiem
                c.put("totalSpent", 0);
            }
        }

        customers.sort((a, b) -> {
            int pa = (int) a.get("pendingWebBookings");
            int pb = (int) b.get("pendingWebBookings");
            if (pa != pb) return Integer.compare(pb, pa);
            return Integer.compare((int) b.get("totalSpent"), (int) a.get("totalSpent"));
        });

        return ResponseEntity.ok(Map.of(
                "customers", customers,
                "stats", Map.of(
                        "totalCustomers", customers.size(),
                        "totalWebBookings", totalWebBookings,
                        "pendingWebBookings", pendingWebBookings
                )
        ));
    }
}
