package com.giatchan.auditlog.controller;

import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.security.AuditLogService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/audit-logs")
public class AuditLogController {

    private final AuditLogService auditLogService;

    public AuditLogController(AuditLogService auditLogService) {
        this.auditLogService = auditLogService;
    }

    @GetMapping
    public ResponseEntity<?> getAuditLogs(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String action,
            HttpServletRequest request) {
        RequestAuthUtils.requireAdmin(request, "Chỉ Quản lý (ADMIN) mới được xem nhật ký kiểm toán bảo mật!");
        return ResponseEntity.ok(auditLogService.queryLogs(page, size, action));
    }
}
