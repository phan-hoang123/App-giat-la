package com.giatchan.staff.controller;

import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.security.TokenStore;
import com.giatchan.staff.dto.StaffDtos.*;
import com.giatchan.staff.service.StaffService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/staff")
public class StaffController {

    private final StaffService staffService;

    public StaffController(StaffService staffService) {
        this.staffService = staffService;
    }

    @GetMapping
    public ResponseEntity<List<StaffItemResponse>> getStaffList(HttpServletRequest request) {
        return ResponseEntity.ok(staffService.getStaffList(RequestAuthUtils.getCurrentUser(request)));
    }

    @PostMapping
    public ResponseEntity<?> createOrUpdateStaff(@RequestBody UpsertStaffRequest body, HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Không có quyền! Chỉ Quản lý (ADMIN) mới được quản lý nhân sự.");
        return ResponseEntity.ok(staffService.createOrUpdateStaff(admin, body, RequestAuthUtils.getClientIp(request)));
    }

    @PutMapping("/{id}/toggle")
    public ResponseEntity<?> toggleStaffRole(@PathVariable("id") Long userId, HttpServletRequest request) {
        TokenStore.SessionUser admin = RequestAuthUtils.requireAdmin(
                request, "Không có quyền! Chỉ Quản lý (ADMIN) mới được thay đổi phân quyền.");
        return ResponseEntity.ok(staffService.toggleStaffRole(admin, userId, RequestAuthUtils.getClientIp(request)));
    }
}
