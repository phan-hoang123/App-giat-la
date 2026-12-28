package com.giatchan.booking.service;

import com.giatchan.booking.dto.PublicBookingDtos.CreatePublicBookingRequest;
import com.giatchan.common.exception.ApiException;
import com.giatchan.common.util.CodeGenerator;
import com.giatchan.common.util.PhoneAndPiiUtils;
import com.giatchan.customer.repository.AddressRepository;
import com.giatchan.finance.repository.PriceRepository;
import com.giatchan.order.enums.OrderStatus;
import com.giatchan.order.repository.OrderRepository;
import com.giatchan.security.OrderPriceValidator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class PublicBookingService {

    private final OrderRepository orderRepository;
    private final AddressRepository addressRepository;
    private final PriceRepository priceRepository;
    private final OrderPriceValidator priceValidator;

    public PublicBookingService(
            OrderRepository orderRepository,
            AddressRepository addressRepository,
            PriceRepository priceRepository,
            OrderPriceValidator priceValidator
    ) {
        this.orderRepository = orderRepository;
        this.addressRepository = addressRepository;
        this.priceRepository = priceRepository;
        this.priceValidator = priceValidator;
    }

    @Transactional
    public Map<String, Object> createPublicBooking(CreatePublicBookingRequest req) {
        String honeypot = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.websiteUrl() : null);
        if (!honeypot.isEmpty()) {
            throw ApiException.badRequest("Yêu cầu không hợp lệ!");
        }

        String customerName = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.customerName() : null);
        String customerPhone = PhoneAndPiiUtils.normalizePhone(req != null ? req.customerPhone() : null);
        String district = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.district() : null);
        String rawAddress = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.address() : null);
        String pickupDate = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.pickupDate() : null);
        String pickupSlot = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.pickupSlot() : null);
        String note = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.note() : null);
        String servicesText = extractServicesText(req != null ? req.services() : null);

        if (customerName.length() < 2 || customerName.length() > 80) {
            throw ApiException.badRequest("Họ tên khách hàng phải từ 2 đến 80 ký tự!");
        }
        if (!PhoneAndPiiUtils.isValidVnPhone(customerPhone)) {
            throw ApiException.badRequest("Số điện thoại chưa đúng định dạng!");
        }
        if (rawAddress.length() < 2 || rawAddress.length() > 220 || district.length() > 80) {
            throw ApiException.badRequest("Địa chỉ lấy đồ không hợp lệ (2–220 ký tự)!");
        }
        if (pickupDate.length() > 20 || pickupSlot.length() > 30 || note.length() > 300 || servicesText.length() > 350) {
            throw ApiException.badRequest("Nội dung lịch hẹn vượt quá độ dài cho phép!");
        }
        if (servicesText.isEmpty()) {
            servicesText = "Giặt chăn & chăm sóc vải";
        }

        int clientEstimate = parseSafeEstimate(req != null ? req.estimate() : null);
        int verifiedEstimate = priceValidator.computeVerifiedPublicEstimate(servicesText, clientEstimate);

        String fullAddress = rawAddress;
        if (!district.isEmpty() && !rawAddress.toLowerCase().contains(district.toLowerCase())) {
            fullAddress = rawAddress + ", " + district;
        }

        StringBuilder itemsBuilder = new StringBuilder("[WEB ĐẶT LỊCH] ").append(servicesText);
        List<String> scheduleParts = new ArrayList<>();
        if (!pickupSlot.isEmpty()) scheduleParts.add(pickupSlot);
        if (!pickupDate.isEmpty()) scheduleParts.add(PhoneAndPiiUtils.formatIsoDate(pickupDate));
        if (!scheduleParts.isEmpty()) {
            itemsBuilder.append(" | Hẹn lấy: ").append(String.join(" · ", scheduleParts));
        }
        if (!note.isEmpty()) {
            itemsBuilder.append(" - Ghi chú: ").append(note);
        }
        String itemsFormatted = itemsBuilder.toString();

        String requestedCode = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.orderCode() : null).toUpperCase();
        String orderCode = (requestedCode.matches("^TD-[A-Z2-9]{8,14}$") && !orderRepository.existsByOrderCode(requestedCode))
                ? requestedCode
                : generateUniqueWebCode();

        long newId = orderRepository.insert(
                orderCode, customerName, customerPhone, fullAddress, itemsFormatted,
                verifiedEstimate, OrderStatus.WEB_BOOKING.name()
        );
        addressRepository.saveIfNotExists(customerPhone, fullAddress);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("message", "Đặt lịch thành công!");
        resp.put("id", newId);
        resp.put("order_code", orderCode);
        resp.put("status", OrderStatus.WEB_BOOKING.name());
        resp.put("customer_name", PhoneAndPiiUtils.maskName(customerName));
        resp.put("customer_phone", PhoneAndPiiUtils.maskPhone(customerPhone));
        resp.put("address", PhoneAndPiiUtils.maskAddress(fullAddress));
        resp.put("items", PhoneAndPiiUtils.sanitizePublicItems(itemsFormatted));
        resp.put("total_amount", verifiedEstimate);
        resp.put("created_at", LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME));
        return resp;
    }

    public List<Map<String, Object>> trackBooking(String q) {
        if (q == null || q.trim().length() < 4 || q.trim().length() > 25) {
            throw ApiException.badRequest("Vui lòng nhập đầy đủ Số điện thoại (10 số) hoặc Mã đơn (VD: TD-xxxx, DHxxxxxx)!");
        }
        String cleanQ = q.trim();
        String normPhone = PhoneAndPiiUtils.normalizePhone(cleanQ);
        boolean isFullPhone = PhoneAndPiiUtils.isValidVnPhone(normPhone);
        boolean isOrderCode = cleanQ.matches("^[A-Za-z0-9\\-]{5,20}$");

        if (!isFullPhone && !isOrderCode) {
            throw ApiException.badRequest("Vui lòng nhập đúng định dạng Số điện thoại hoặc Mã lịch hẹn!");
        }

        List<Map<String, Object>> rows = isFullPhone
                ? orderRepository.trackByPhone(normPhone)
                : orderRepository.trackByOrderCode(cleanQ);

        List<Map<String, Object>> safeRows = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> masked = new LinkedHashMap<>();
            masked.put("id", row.get("id"));
            masked.put("order_code", row.get("order_code"));
            masked.put("customer_name", PhoneAndPiiUtils.maskName(String.valueOf(row.getOrDefault("customer_name", ""))));
            masked.put("customer_phone", PhoneAndPiiUtils.maskPhone(String.valueOf(row.getOrDefault("customer_phone", ""))));
            masked.put("address", PhoneAndPiiUtils.maskAddress(row.get("address") != null ? row.get("address").toString() : ""));
            masked.put("items", PhoneAndPiiUtils.sanitizePublicItems(row.get("items") != null ? row.get("items").toString() : ""));
            masked.put("total_amount", row.get("total_amount"));
            masked.put("status", row.get("status"));
            masked.put("created_at", row.get("created_at"));
            safeRows.add(masked);
        }
        return safeRows;
    }

    public List<Map<String, Object>> getPublicPrices() {
        return priceRepository.findPublicPricesOrderById();
    }

    public Map<String, Object> getPublicSummary() {
        return Map.of(
                "totalOrders", orderRepository.countNonCancelled(),
                "completedOrders", orderRepository.countCompleted(),
                "totalServices", priceRepository.countAll()
        );
    }

    private String extractServicesText(Object rawServices) {
        if (rawServices instanceof List<?> list) {
            List<String> names = new ArrayList<>();
            for (Object s : list) {
                if (s != null && !s.toString().trim().isEmpty()) {
                    names.add(s.toString().trim());
                    if (names.size() >= 15) break;
                }
            }
            return String.join(", ", names);
        }
        return rawServices != null ? rawServices.toString().trim() : "";
    }

    private int parseSafeEstimate(String raw) {
        if (raw == null || raw.isBlank()) return 0;
        try {
            int parsed = (int) Math.round(Double.parseDouble(raw.trim()));
            return Math.max(0, Math.min(parsed, 50_000_000));
        } catch (Exception ignored) {
            return 0;
        }
    }

    private String generateUniqueWebCode() {
        for (int i = 0; i < 5; i++) {
            String candidate = CodeGenerator.generate("TD-", 8);
            if (!orderRepository.existsByOrderCode(candidate)) return candidate;
        }
        return CodeGenerator.generate("TD-", 8);
    }
}
