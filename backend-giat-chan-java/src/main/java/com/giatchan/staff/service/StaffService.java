package com.giatchan.staff.service;

import com.giatchan.auth.enums.UserRole;
import com.giatchan.auth.repository.UserRepository;
import com.giatchan.common.exception.ApiException;
import com.giatchan.common.util.PhoneAndPiiUtils;
import com.giatchan.security.AuditLogService;
import com.giatchan.security.TokenStore;
import com.giatchan.staff.dto.StaffDtos.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class StaffService {

    private final UserRepository userRepository;
    private final TokenStore tokenStore;
    private final AuditLogService auditLogService;
    private final BCryptPasswordEncoder passwordEncoder;

    public StaffService(
            UserRepository userRepository,
            TokenStore tokenStore,
            AuditLogService auditLogService,
            BCryptPasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.tokenStore = tokenStore;
        this.auditLogService = auditLogService;
        this.passwordEncoder = passwordEncoder;
    }

    public List<StaffItemResponse> getStaffList(TokenStore.SessionUser caller) {
        boolean callerIsAdmin = caller != null && "ADMIN".equalsIgnoreCase(caller.role());
        List<Map<String, Object>> users = userRepository.findAllStaffOrderById();
        List<StaffItemResponse> result = new ArrayList<>();

        for (Map<String, Object> u : users) {
            Long uid = (u.get("id") instanceof Number n) ? n.longValue() : null;
            String phone = u.get("phone") != null ? u.get("phone").toString() : "";
            boolean isSelf = caller != null && Objects.equals(caller.id(), uid);

            result.add(new StaffItemResponse(
                    u.get("id"),
                    u.get("name"),
                    (callerIsAdmin || isSelf) ? phone : PhoneAndPiiUtils.maskStaffPhone(phone),
                    UserRole.normalize(u.get("role")),
                    1
            ));
        }
        return result;
    }

    public Map<String, Object> createOrUpdateStaff(TokenStore.SessionUser admin, UpsertStaffRequest req, String clientIp) {
        String name = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.name() : null);
        String phone = PhoneAndPiiUtils.trimOrEmpty(req != null ? req.phone() : null);
        String password = (req != null && req.password() != null) ? req.password() : "";
        String role = UserRole.normalize(req != null ? req.role() : null);

        if (name.isEmpty() || phone.isEmpty() || password.isEmpty()) {
            throw ApiException.badRequest("Vui lòng nhập đủ tên, SĐT và mật khẩu!");
        }
        if (name.length() > 100 || !PhoneAndPiiUtils.isValidVnPhone(phone)) {
            throw ApiException.badRequest("Họ tên hoặc SĐT nhân sự không hợp lệ!");
        }
        if (password.length() < 6 || password.length() > 72) {
            throw ApiException.badRequest("Mật khẩu nhân sự phải từ 6 đến 72 ký tự!");
        }

        String hashedPassword = passwordEncoder.encode(password);
        if (userRepository.existsByPhone(phone)) {
            userRepository.updateByPhone(phone, name, hashedPassword, role);
            tokenStore.revokeSessionsByPhone(phone);
            auditLogService.logEvent("STAFF_UPDATED", admin, clientIp,
                    "phone:" + phone, "Updated role=" + role + " & revoked prior sessions");
            return Map.of("message", "Đã cập nhật thông tin, quyền & làm mới phiên đăng nhập nhân sự!");
        }

        userRepository.insert(phone, name, hashedPassword, role);
        auditLogService.logEvent("STAFF_CREATED", admin, clientIp, "phone:" + phone, "Created role=" + role);
        return Map.of("message", "Đã thêm nhân viên thành công!");
    }

    public Map<String, Object> toggleStaffRole(TokenStore.SessionUser admin, Long userId, String clientIp) {
        if (Objects.equals(admin.id(), userId)) {
            throw ApiException.badRequest("Không thể tự hạ quyền tài khoản Quản lý đang đăng nhập!");
        }
        if (userRepository.toggleRoleById(userId) == 0) {
            throw ApiException.notFound("Không tìm thấy tài khoản nhân sự!");
        }
        tokenStore.revokeSessionsByUserId(userId);
        auditLogService.logEvent("STAFF_ROLE_TOGGLED", admin, clientIp,
                "userId:" + userId, "Toggled ADMIN/STAFF & revoked sessions");
        return Map.of("message", "Đã chuyển đổi quyền ADMIN / STAFF & thu hồi phiên cũ!");
    }
}
