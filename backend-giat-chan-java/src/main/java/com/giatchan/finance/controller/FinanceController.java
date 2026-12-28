package com.giatchan.finance.controller;

import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.finance.dto.FinanceDtos.*;
import com.giatchan.finance.service.FinanceService;
import com.giatchan.security.TokenStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class FinanceController {

    private final FinanceService financeService;

    public FinanceController(FinanceService financeService) {
        this.financeService = financeService;
    }

    @GetMapping("/transactions")
    public ResponseEntity<?> getTransactions(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q,
            HttpServletRequest request) {
        return ResponseEntity.ok(
                financeService.getTransactions(RequestAuthUtils.isAdmin(request), page, size, type, q));
    }

    @PostMapping("/transactions")
    public ResponseEntity<?> createTransaction(@RequestBody CreateTransactionRequest body, HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Chỉ Quản lý (ADMIN) mới có quyền ghi sổ quỹ thu/chi!");
        return ResponseEntity.ok(financeService.createTransaction(admin, body, RequestAuthUtils.getClientIp(request)));
    }

    @GetMapping("/prices")
    public ResponseEntity<?> getPrices() {
        return ResponseEntity.ok(financeService.getPrices());
    }

    @PutMapping("/prices")
    public ResponseEntity<?> updatePrices(@RequestBody UpdatePricesRequest body, HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Chỉ Quản lý (ADMIN) mới có quyền cập nhật bảng giá!");
        return ResponseEntity.ok(financeService.updatePrices(admin, body, RequestAuthUtils.getClientIp(request)));
    }
}
