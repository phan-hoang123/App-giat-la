package com.giatchan.customer.service;

import com.giatchan.common.exception.ApiException;
import com.giatchan.common.util.PhoneAndPiiUtils;
import com.giatchan.customer.dto.CustomerDtos.AddAddressRequest;
import com.giatchan.customer.repository.AddressRepository;
import com.giatchan.order.repository.OrderRepository;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class CustomerService {

    private final AddressRepository addressRepository;
    private final OrderRepository orderRepository;

    public CustomerService(AddressRepository addressRepository, OrderRepository orderRepository) {
        this.addressRepository = addressRepository;
        this.orderRepository = orderRepository;
    }

    public List<Map<String, Object>> getAddresses(String phone) {
        if (phone == null || phone.trim().isEmpty() || phone.trim().length() > 25) {
            throw ApiException.badRequest("Vui lòng cung cấp số điện thoại hợp lệ!");
        }
        return addressRepository.findByPhoneLimit10(phone.trim());
    }

    public Map<String, Object> addAddress(AddAddressRequest req) {
        String phone = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.phone() : null);
        String text = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.text() : null);

        if (phone.isEmpty() || text.isEmpty()) {
            throw ApiException.badRequest("Vui lòng nhập đầy đủ SĐT và địa chỉ!");
        }
        if (phone.length() > 20 || text.length() > 250) {
            throw ApiException.badRequest("Dữ liệu SĐT hoặc địa chỉ vượt quá độ dài cho phép!");
        }
        if (addressRepository.exists(phone, text)) {
            return Map.of("id", "0", "text", text);
        }
        String newId = addressRepository.insertReturningId(phone, text);
        return Map.of("id", newId, "text", text);
    }

    public Map<String, Object> getCustomersSummary(boolean callerIsAdmin) {
        List<Map<String, Object>> orders = orderRepository.findAllDesc();
        List<Map<String, Object>> savedAddresses = addressRepository.findAllDesc();

        Map<String, List<String>> phoneAddrBook = new HashMap<>();
        for (Map<String, Object> row : savedAddresses) {
            String ph = PhoneAndPiiUtils.normalizePhone(String.valueOf(row.getOrDefault("phone", "")));
            String addr = String.valueOf(row.getOrDefault("address_text", "")).trim();
            if (!ph.isEmpty() && !addr.isEmpty()) {
                List<String> list = phoneAddrBook.computeIfAbsent(ph, k -> new ArrayList<>());
                if (!list.contains(addr)) list.add(addr);
            }
        }

        Map<String, Map<String, Object>> customerMap = new LinkedHashMap<>();
        int totalWebBookings = 0;
        int pendingWebBookings = 0;

        for (Map<String, Object> o : orders) {
            String name = String.valueOf(o.getOrDefault("customer_name", "Khách lẻ")).trim();
            String phone = PhoneAndPiiUtils.normalizePhone(String.valueOf(o.getOrDefault("customer_phone", "")));
            String address = o.get("address") != null ? o.get("address").toString().trim() : "";
            String items = o.get("items") != null ? o.get("items").toString() : "";
            String code = o.get("order_code") != null ? o.get("order_code").toString() : "";
            String status = o.get("status") != null ? o.get("status").toString().toUpperCase() : "NEED_PICKUP";
            int amount = (o.get("total_amount") instanceof Number n) ? n.intValue() : 0;
            Object createdAt = o.get("created_at");

            boolean isWeb = "WEB_BOOKING".equals(status) || items.contains("[WEB")
                    || code.toUpperCase().startsWith("TD-")
                    || code.toUpperCase().startsWith("WEB-")
                    || code.toUpperCase().startsWith("AURA-");
            boolean isAgent = items.contains("[ĐIỂM THU]");

            if (isWeb) {
                totalWebBookings++;
                if ("WEB_BOOKING".equals(status)) pendingWebBookings++;
            }

            String key = !phone.isEmpty() ? phone : ("NAME:" + name.toLowerCase());
            Map<String, Object> cus = customerMap.computeIfAbsent(key, k -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("key", k);
                m.put("name", name);
                m.put("phone", phone);
                m.put("address", address);
                List<String> addrList = new ArrayList<>();
                if (!address.isEmpty()) addrList.add(address);
                if (!phone.isEmpty() && phoneAddrBook.containsKey(phone)) {
                    for (String a : phoneAddrBook.get(phone)) {
                        if (!addrList.contains(a)) addrList.add(a);
                    }
                }
                m.put("addresses", addrList);
                m.put("totalOrders", 0);
                m.put("webBookingsCount", 0);
                m.put("pendingWebBookings", 0);
                m.put("completedOrders", 0);
                m.put("totalSpent", 0);
                m.put("isAgent", false);
                m.put("isWebCustomer", false);
                m.put("lastOrderAt", createdAt);
                return m;
            });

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
            if (isAgent) cus.put("isAgent", true);
            if ((cus.get("address") == null || cus.get("address").toString().isEmpty()) && !address.isEmpty()) {
                cus.put("address", address);
            }
            @SuppressWarnings("unchecked")
            List<String> addrs = (List<String>) cus.get("addresses");
            if (!address.isEmpty() && !addrs.contains(address)) addrs.add(address);
        }

        List<Map<String, Object>> customers = new ArrayList<>(customerMap.values());
        for (Map<String, Object> c : customers) {
            int spent = (int) c.get("totalSpent");
            int count = (int) c.get("totalOrders");
            boolean isAgent = (boolean) c.get("isAgent");
            c.put("isVip", !isAgent && (spent >= 1_000_000 || count >= 5));
            if (!callerIsAdmin) c.put("totalSpent", 0);
        }

        customers.sort((a, b) -> {
            int pa = (int) a.get("pendingWebBookings");
            int pb = (int) b.get("pendingWebBookings");
            return pa != pb ? Integer.compare(pb, pa) : Integer.compare((int) b.get("totalSpent"), (int) a.get("totalSpent"));
        });

        return Map.of(
                "customers", customers,
                "stats", Map.of(
                        "totalCustomers", customers.size(),
                        "totalWebBookings", totalWebBookings,
                        "pendingWebBookings", pendingWebBookings
                )
        );
    }
}
