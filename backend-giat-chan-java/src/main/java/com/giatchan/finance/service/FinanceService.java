package com.giatchan.finance.service;

import com.giatchan.common.dto.PageResponse;
import com.giatchan.common.exception.ApiException;
import com.giatchan.common.util.CodeGenerator;
import com.giatchan.common.util.PhoneAndPiiUtils;
import com.giatchan.finance.dto.FinanceDtos.*;
import com.giatchan.finance.enums.TransactionType;
import com.giatchan.finance.repository.PriceRepository;
import com.giatchan.finance.repository.TransactionRepository;
import com.giatchan.security.AuditLogService;
import com.giatchan.security.TokenStore;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

@Service
public class FinanceService {

    private final TransactionRepository transactionRepository;
    private final PriceRepository priceRepository;
    private final AuditLogService auditLogService;

    public FinanceService(
            TransactionRepository transactionRepository,
            PriceRepository priceRepository,
            AuditLogService auditLogService
    ) {
        this.transactionRepository = transactionRepository;
        this.priceRepository = priceRepository;
        this.auditLogService = auditLogService;
    }

    public Object getTransactions(boolean isAdmin, Integer page, Integer size, String type, String q) {
        if (page == null) {
            return isAdmin ? transactionRepository.findAllDesc() : transactionRepository.findTodayShiftIn();
        }
        int pageNum = Math.max(1, page);
        int pageSize = (size != null && size > 0 && size <= 100) ? size : 10;
        if (!isAdmin) {
            return PageResponse.empty(pageNum, pageSize);
        }
        int offset = (pageNum - 1) * pageSize;
        int total = transactionRepository.countFiltered(type, q);
        List<Map<String, Object>> content = transactionRepository.findFilteredPage(type, q, pageSize, offset);
        return PageResponse.of(content, pageNum, pageSize, total);
    }

    public Map<String, Object> createTransaction(TokenStore.SessionUser admin, CreateTransactionRequest req, String clientIp) {
        String type = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.type() : null).toUpperCase();
        String description = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.description() : null);

        int amount;
        try {
            amount = Integer.parseInt(String.valueOf(req != null ? req.amount() : null).trim());
        } catch (Exception e) {
            throw ApiException.badRequest("Số tiền giao dịch phải là số nguyên hợp lệ!");
        }

        if (!TransactionType.isValid(type)) {
            throw ApiException.badRequest("Loại giao dịch phải là IN hoặc OUT!");
        }
        if (amount <= 0 || amount > 500_000_000) {
            throw ApiException.badRequest("Số tiền giao dịch không hợp lệ!");
        }
        if (description.isEmpty() || description.length() > 300) {
            throw ApiException.badRequest("Nội dung giao dịch không hợp lệ (1–300 ký tự)!");
        }

        if ("IN".equals(type) && description.startsWith("Thu tiền đơn ")) {
            String orderPrefix = description.split("\\s+-\\s+")[0].trim();
            if (orderPrefix.length() > "Thu tiền đơn ".length()
                    && transactionRepository.existsOrderIncomeByPrefix(orderPrefix)) {
                return Map.of(
                        "message", "Phiếu thu của đơn hàng này đã được ghi nhận tự động!",
                        "deduplicated", true
                );
            }
        }

        String rawCode = PhoneAndPiiUtils.trimOrEmpty(req.transCode());
        String transCode = (!rawCode.isEmpty() && rawCode.length() <= 20)
                ? rawCode
                : CodeGenerator.generate("IN".equals(type) ? "THU-" : "CHI-", 8);

        transactionRepository.insert(transCode, type, amount, description);
        auditLogService.logEvent("TRANSACTION_CREATED", admin, clientIp, transCode, type + " amount=" + amount);
        return Map.of("message", "Ghi sổ quỹ thành công!");
    }

    public List<Map<String, Object>> getPrices() {
        List<Map<String, Object>> results = priceRepository.findAll();
        if (results.isEmpty()) {
            return List.of(
                    Map.of("id", 1, "name", "Chăn to (Khách lẻ)", "price", "35000"),
                    Map.of("id", 2, "name", "Chăn nhỏ (Khách lẻ)", "price", "25000")
            );
        }
        return results;
    }

    @Transactional
    public Map<String, Object> updatePrices(TokenStore.SessionUser admin, UpdatePricesRequest req, String clientIp) {
        List<PriceItemRequest> prices = (req != null) ? req.prices() : null;
        if (prices == null || prices.isEmpty() || prices.size() > 100) {
            throw ApiException.badRequest("Danh sách bảng giá không hợp lệ (1–100 mục)!");
        }

        for (PriceItemRequest item : prices) {
            if (item == null) {
                throw ApiException.badRequest("Dữ liệu bảng giá không hợp lệ!");
            }
            String name = PhoneAndPiiUtils.trimOrEmpty(item.name());
            String priceStr = PhoneAndPiiUtils.trimOrEmpty(item.price());
            if (name.isEmpty() || name.length() > 120 || priceStr.isEmpty()) {
                throw ApiException.badRequest("Tên dịch vụ và đơn giá không hợp lệ!");
            }
            try {
                int val = Integer.parseInt(priceStr);
                if (val <= 0 || val > 50_000_000) {
                    throw ApiException.badRequest("Đơn giá phải nằm trong khoảng hợp lệ!");
                }
            } catch (NumberFormatException e) {
                throw ApiException.badRequest("Đơn giá phải là số nguyên dương!");
            }
        }

        priceRepository.deleteAll();
        for (PriceItemRequest item : prices) {
            priceRepository.insert(item.name().trim(), item.price().trim());
        }
        auditLogService.logEvent("PRICES_UPDATED", admin, clientIp, "prices", "Updated " + prices.size() + " price items");
        return Map.of("message", "Đã cập nhật bảng giá!");
    }
}
