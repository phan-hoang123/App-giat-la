package com.giatchan.order.controller;

import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.order.dto.OrderDtos.*;
import com.giatchan.order.service.OrderService;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public ResponseEntity<?> getAllOrders(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            HttpServletRequest request) {
        return ResponseEntity.ok(
                orderService.getAllOrders(RequestAuthUtils.isAdmin(request), page, size, status, q));
    }

    @PostMapping
    public ResponseEntity<?> createOrder(@RequestBody CreateOrderRequest body, HttpServletRequest request) {
        return ResponseEntity.ok(orderService.createOrder(RequestAuthUtils.isAdmin(request), body));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateOrder(
            @PathVariable("id") Long orderId,
            @RequestBody UpdateOrderRequest body,
            HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Chỉ Quản lý (ADMIN) mới có quyền sửa đơn hàng!");
        return ResponseEntity.ok(orderService.updateOrder(admin, orderId, body, RequestAuthUtils.getClientIp(request)));
    }

    @PutMapping("/{id}/status")
    public ResponseEntity<?> updateOrderStatus(
            @PathVariable("id") Long orderId,
            @RequestBody UpdateOrderStatusRequest body,
            HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Chỉ Quản lý (ADMIN) mới có quyền đổi trạng thái quản trị / trả hàng!");
        return ResponseEntity.ok(orderService.updateOrderStatus(admin, orderId, body, RequestAuthUtils.getClientIp(request)));
    }

    @PutMapping("/{id}/confirm-booking")
    public ResponseEntity<?> confirmWebBooking(
            @PathVariable("id") Long orderId,
            @RequestBody ConfirmBookingRequest body,
            HttpServletRequest request) {
        return ResponseEntity.ok(orderService.confirmWebBooking(RequestAuthUtils.isAdmin(request), orderId, body));
    }
}
