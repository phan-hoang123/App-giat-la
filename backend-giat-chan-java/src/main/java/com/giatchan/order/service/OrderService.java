package com.giatchan.order.service;

import com.giatchan.common.dto.PageResponse;
import com.giatchan.common.exception.ApiException;
import com.giatchan.common.util.CodeGenerator;
import com.giatchan.common.util.PhoneAndPiiUtils;
import com.giatchan.customer.repository.AddressRepository;
import com.giatchan.finance.repository.TransactionRepository;
import com.giatchan.order.dto.OrderDtos.*;
import com.giatchan.order.enums.OrderStatus;
import com.giatchan.order.repository.OrderRepository;
import com.giatchan.security.AuditLogService;
import com.giatchan.security.OrderPriceValidator;
import com.giatchan.security.TokenStore;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final TransactionRepository transactionRepository;
    private final AddressRepository addressRepository;
    private final OrderPriceValidator priceValidator;
    private final AuditLogService auditLogService;

    public OrderService(
            OrderRepository orderRepository,
            TransactionRepository transactionRepository,
            AddressRepository addressRepository,
            OrderPriceValidator priceValidator,
            AuditLogService auditLogService
    ) {
        this.orderRepository = orderRepository;
        this.transactionRepository = transactionRepository;
        this.addressRepository = addressRepository;
        this.priceValidator = priceValidator;
        this.auditLogService = auditLogService;
    }

    public Object getAllOrders(boolean isAdmin, Integer page, Integer size, String status, String q) {
        if (page == null) {
            return isAdmin ? orderRepository.findAllDesc() : orderRepository.findRecentDesc(300);
        }
        int pageNum = Math.max(1, page);
        int pageSize = (size != null && size > 0 && size <= 100) ? size : 10;
        int offset = (pageNum - 1) * pageSize;
        int total = orderRepository.countFiltered(status, q);
        return PageResponse.of(orderRepository.findFilteredPage(status, q, pageSize, offset), pageNum, pageSize, total);
    }

    public Map<String, Object> createOrder(boolean callerIsAdmin, CreateOrderRequest req) {
        String customerName = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.customerName() : null);
        String customerPhone = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.customerPhone() : null);
        String address = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.address() : null);
        String items = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.items() : null);
        int totalAmount = parseTotalAmount(req != null ? req.totalAmount() : null);

        validateOrderFields(customerName, customerPhone, address, items, "Chi tiết dịch vụ giặt không được để trống!");

        OrderPriceValidator.PriceCheckResult priceCheck =
                priceValidator.validateOrderAmount(items, totalAmount, callerIsAdmin, false);
        if (!priceCheck.valid()) {
            throw ApiException.badRequest(Objects.requireNonNullElse(priceCheck.errorMessage(), "Tổng tiền đơn hàng không hợp lệ!"));
        }

        String rawCode = PhoneAndPiiUtils.trimOrEmpty(req.orderCode());
        String orderCode = (!rawCode.isEmpty() && rawCode.length() <= 20)
                ? rawCode
                : CodeGenerator.generate("DH", 8);

        long newId = orderRepository.insert(
                orderCode, customerName, customerPhone, address, items,
                priceCheck.verifiedTotal(), OrderStatus.NEED_PICKUP.name()
        );
        return Map.of("message", "Lưu đơn hàng thành công!", "id", newId);
    }

    @Transactional
    public Map<String, Object> updateOrder(TokenStore.SessionUser admin, Long orderId, UpdateOrderRequest req, String clientIp) {
        Map<String, Object> existing = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy đơn hàng cần sửa!"));

        String currentStatus = PhoneAndPiiUtils.trimOrEmpty(
                existing.get("status") != null ? existing.get("status").toString() : null).toUpperCase();
        if ("COMPLETED".equals(currentStatus) || "CANCELLED".equals(currentStatus)) {
            throw ApiException.badRequest("Không thể sửa đơn hàng đã trả hoặc đã hủy!");
        }

        String customerName = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.customerName() : null);
        String customerPhone = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.customerPhone() : null);
        String address = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.address() : null);
        String items = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.items() : null);
        int totalAmount = parseTotalAmount(req != null ? req.totalAmount() : null);

        validateOrderFields(customerName, customerPhone, address, items, "Vui lòng chọn ít nhất 1 món trong bảng giá!");

        OrderPriceValidator.PriceCheckResult priceCheck =
                priceValidator.validateOrderAmount(items, totalAmount, true, false);
        if (!priceCheck.valid()) {
            throw ApiException.badRequest(Objects.requireNonNullElse(priceCheck.errorMessage(), "Tổng tiền đơn hàng không hợp lệ!"));
        }
        int verifiedTotal = priceCheck.verifiedTotal();

        orderRepository.updateDetails(orderId, customerName, customerPhone, address, items, verifiedTotal);

        if (req.mergedIds() != null) {
            for (Object item : req.mergedIds()) {
                if (item == null) continue;
                try {
                    Long extraId = Long.parseLong(item.toString().trim());
                    if (!extraId.equals(orderId)) {
                        orderRepository.deleteActiveOrderById(extraId);
                    }
                } catch (NumberFormatException ignored) {}
            }
        }

        addressRepository.saveIfNotExists(customerPhone, address);
        auditLogService.logEvent("ORDER_UPDATED", admin, clientIp, "orderId:" + orderId, "totalAmount=" + verifiedTotal);
        return Map.of("message", "Đã cập nhật đơn hàng thành công!", "id", orderId);
    }

    @Transactional
    public Map<String, Object> updateOrderStatus(TokenStore.SessionUser admin, Long orderId, UpdateOrderStatusRequest req, String clientIp) {
        String newStatus = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.newStatus() : null).toUpperCase();
        if (!OrderStatus.isValid(newStatus)) {
            throw ApiException.badRequest("Trạng thái đơn hàng không hợp lệ!");
        }

        Map<String, Object> existing = orderRepository.findSummaryByIdForUpdate(orderId)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy đơn hàng!"));

        String currentStatus = PhoneAndPiiUtils.trimOrEmpty(
                existing.get("status") != null ? existing.get("status").toString() : null).toUpperCase();

        if ("COMPLETED".equals(currentStatus) && "COMPLETED".equals(newStatus)) {
            throw ApiException.conflict("Đơn hàng này đã được trả khách và ghi nhận doanh thu trước đó!");
        }
        if ("CANCELLED".equals(currentStatus) && "COMPLETED".equals(newStatus)) {
            throw ApiException.badRequest("Không thể hoàn tất trả hàng cho đơn đã hủy!");
        }

        orderRepository.updateStatus(orderId, newStatus);

        boolean transactionRecorded = false;
        if (!"COMPLETED".equals(currentStatus) && "COMPLETED".equals(newStatus)) {
            int totalAmount = (existing.get("total_amount") instanceof Number num) ? num.intValue() : 0;
            if (totalAmount > 0) {
                String orderCode = existing.get("order_code") != null ? existing.get("order_code").toString().trim() : ("#" + orderId);
                String customerName = existing.get("customer_name") != null ? existing.get("customer_name").toString().trim() : "Khách hàng";
                String customerPhone = existing.get("customer_phone") != null ? existing.get("customer_phone").toString().trim() : "";

                String orderMarker = "Thu tiền đơn " + orderCode;
                if (!transactionRepository.existsOrderIncomeByPrefix(orderMarker)) {
                    String transCode = CodeGenerator.generate("THU-", 8);
                    String desc = orderMarker + " - " + customerName + (!customerPhone.isEmpty() ? " (" + customerPhone + ")" : "");
                    if (desc.length() > 300) desc = desc.substring(0, 300);
                    transactionRepository.insert(transCode, "IN", totalAmount, desc);
                }
                transactionRecorded = true;
            }
        }

        auditLogService.logEvent("ORDER_STATUS_CHANGED", admin, clientIp,
                "orderId:" + orderId, currentStatus + "->" + newStatus + " txRecorded=" + transactionRecorded);

        return Map.of(
                "message", "Đã cập nhật trạng thái!",
                "status", newStatus,
                "transactionRecorded", transactionRecorded
        );
    }

    @Transactional
    public Map<String, Object> confirmWebBooking(boolean callerIsAdmin, Long orderId, ConfirmBookingRequest req) {
        Map<String, Object> existing = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy lịch đặt cần xác nhận!"));

        String currentStatus = PhoneAndPiiUtils.trimOrEmpty(
                existing.get("status") != null ? existing.get("status").toString() : null).toUpperCase();
        if (!"WEB_BOOKING".equals(currentStatus)) {
            throw ApiException.forbidden("Chỉ được phép xác nhận tiếp nhận đối với đơn đang ở trạng thái Lịch hẹn Web (WEB_BOOKING)!");
        }

        String customerName = (req != null && req.customerName() != null)
                ? req.customerName().trim() : String.valueOf(existing.get("customer_name"));
        String customerPhone = (req != null && req.customerPhone() != null)
                ? req.customerPhone().trim() : String.valueOf(existing.getOrDefault("customer_phone", ""));
        String address = (req != null && req.address() != null)
                ? req.address().trim() : String.valueOf(existing.getOrDefault("address", ""));
        String items = (req != null && req.items() != null)
                ? req.items().trim() : String.valueOf(existing.getOrDefault("items", ""));
        String nextStatus = (req != null && req.newStatus() != null)
                ? req.newStatus().trim().toUpperCase() : "NEED_PICKUP";

        if (!List.of("NEED_PICKUP", "PROCESSING", "CANCELLED").contains(nextStatus)) {
            nextStatus = "NEED_PICKUP";
        }
        if (customerName.isEmpty() || customerName.length() > 100
                || customerPhone.length() > 20 || address.length() > 300 || items.length() > 2000) {
            throw ApiException.badRequest("Thông tin tiếp nhận lịch đặt không hợp lệ!");
        }

        int totalAmount = 0;
        boolean hasClientTotal = (req != null && req.totalAmount() != null);
        if (hasClientTotal) {
            totalAmount = parseTotalAmount(req.totalAmount());
        } else if (existing.get("total_amount") instanceof Number num) {
            totalAmount = num.intValue();
        }

        if ((!"CANCELLED".equals(nextStatus) && totalAmount < 0) || totalAmount > 100_000_000) {
            throw ApiException.badRequest("Tổng tiền đơn hàng không hợp lệ!");
        }
        if (!"CANCELLED".equals(nextStatus) && hasClientTotal && totalAmount > 0) {
            OrderPriceValidator.PriceCheckResult priceCheck =
                    priceValidator.validateOrderAmount(items, totalAmount, callerIsAdmin, true);
            if (!priceCheck.valid()) {
                throw ApiException.badRequest(Objects.requireNonNullElse(priceCheck.errorMessage(), "Tổng tiền đơn hàng không hợp lệ!"));
            }
            totalAmount = priceCheck.verifiedTotal();
        }

        if (orderRepository.confirmWebBookingAtomic(orderId, customerName, customerPhone, address, items, totalAmount, nextStatus) == 0) {
            throw ApiException.conflict("Lịch hẹn này vừa được nhân viên khác tiếp nhận!");
        }
        addressRepository.saveIfNotExists(customerPhone, address);

        return Map.of(
                "message", "Đã xác nhận tiếp nhận lịch đặt Web vào kho!",
                "id", orderId,
                "status", nextStatus
        );
    }

    private int parseTotalAmount(String raw) {
        try {
            return Integer.parseInt(String.valueOf(raw).trim());
        } catch (Exception e) {
            throw ApiException.badRequest("Tổng tiền phải là số nguyên hợp lệ!");
        }
    }

    private void validateOrderFields(String name, String phone, String address, String items, String emptyItemsMsg) {
        if (name.isEmpty() || name.length() > 100) {
            throw ApiException.badRequest("Tên khách hàng không hợp lệ (1–100 ký tự)!");
        }
        if (phone.length() > 20 || address.length() > 300 || items.length() > 2000) {
            throw ApiException.badRequest("Thông tin đơn hàng vượt quá độ dài cho phép!");
        }
        if (items.isEmpty()) {
            throw ApiException.badRequest(emptyItemsMsg);
        }
    }
}
