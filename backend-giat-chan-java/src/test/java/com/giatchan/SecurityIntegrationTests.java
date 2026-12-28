package com.giatchan;

import com.giatchan.auditlog.controller.AuditLogController;
import com.giatchan.auth.controller.AuthController;
import com.giatchan.auth.repository.UserRepository;
import com.giatchan.auth.service.AuthService;
import com.giatchan.booking.controller.PublicBookingController;
import com.giatchan.booking.service.PublicBookingService;
import com.giatchan.common.config.SecurityBeanConfig;
import com.giatchan.common.exception.GlobalExceptionHandler;
import com.giatchan.customer.controller.CustomerController;
import com.giatchan.customer.repository.AddressRepository;
import com.giatchan.customer.service.CustomerService;
import com.giatchan.filter.AuthFilter;
import com.giatchan.finance.controller.FinanceController;
import com.giatchan.finance.repository.PriceRepository;
import com.giatchan.finance.repository.TransactionRepository;
import com.giatchan.finance.service.FinanceService;
import com.giatchan.inventory.controller.InventoryController;
import com.giatchan.inventory.repository.InventoryRepository;
import com.giatchan.inventory.service.InventoryService;
import com.giatchan.order.controller.OrderController;
import com.giatchan.order.repository.OrderRepository;
import com.giatchan.order.service.OrderService;
import com.giatchan.security.AuditLogService;
import com.giatchan.security.OrderPriceValidator;
import com.giatchan.security.RateLimiter;
import com.giatchan.security.TokenStore;
import com.giatchan.staff.controller.StaffController;
import com.giatchan.staff.service.StaffService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.sql.SQLException;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        AuthController.class,
        StaffController.class,
        InventoryController.class,
        AuditLogController.class,
        FinanceController.class,
        OrderController.class,
        CustomerController.class,
        PublicBookingController.class
})
@Import({
        // Common & Security
        SecurityBeanConfig.class,
        GlobalExceptionHandler.class,
        AuthFilter.class,
        TokenStore.class,
        RateLimiter.class,
        OrderPriceValidator.class,
        AuditLogService.class,
        // Repositories
        UserRepository.class,
        InventoryRepository.class,
        TransactionRepository.class,
        PriceRepository.class,
        OrderRepository.class,
        AddressRepository.class,
        // Services
        AuthService.class,
        StaffService.class,
        InventoryService.class,
        FinanceService.class,
        OrderService.class,
        CustomerService.class,
        PublicBookingService.class
})
@SuppressWarnings({"null", "unchecked"})
class SecurityIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TokenStore tokenStore;

    @MockitoBean
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private PlatformTransactionManager transactionManager;

    private String adminToken;
    private String staffToken;

    @BeforeEach
    void setUp() {
        when(transactionManager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        when(jdbcTemplate.queryForList("SELECT name, price FROM prices")).thenReturn(List.of(
                Map.of("name", "Chăn to", "price", "35000"),
                Map.of("name", "Đệm 3 mảnh (5 phân)", "price", "105000")
        ));

        adminToken = tokenStore.createSession(1L, "Quản lý Hoàng", "0367393784", "ADMIN");
        staffToken = tokenStore.createSession(2L, "Nhân viên Tuấn", "0988111222", "STAFF");
    }

    @Test
    @DisplayName("1. Default-Deny 401 & HTTP Security Headers (CSP, HSTS, X-Frame-Options, nosniff)")
    void shouldRejectUnauthenticatedRequestAndAttachSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/orders")
                        .with(req -> {
                            req.setRemoteAddr("127.0.0.1");
                            return req;
                        })
                        .header("X-Forwarded-Proto", "https"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")))
                .andExpect(header().string("Strict-Transport-Security", containsString("max-age=31536000")));
    }

    @Test
    @DisplayName("2. Chặn tấn công Path Traversal (..) và Matrix Parameter (;jsessionid=...) vượt mặt AuthFilter")
    void shouldBlockPathTraversalAndNormalizeMatrixParameters() throws Exception {
        mockMvc.perform(get("/api/public/../orders"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/prices;bypass=1")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prices\":[{\"name\":\"Chăn to\",\"price\":\"1000\"}]}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("3. TokenStore chỉ lưu mã băm SHA-256 (không lưu raw token) & thu hồi tức thì khi đổi quyền")
    void shouldStoreHashedTokenOnlyAndRevokeImmediately() throws Exception {
        String tempStaffToken = tokenStore.createSession(99L, "Nhân sự Test", "0912345678", "STAFF");
        assertThat(tokenStore.containsRawKeyInMemoryForTest(tempStaffToken)).isFalse();
        assertThat(tokenStore.getSession(tempStaffToken)).isNotNull();

        tokenStore.revokeSessionsByUserId(99L);
        assertThat(tokenStore.getSession(tempStaffToken)).isNull();

        mockMvc.perform(get("/api/me").header("Authorization", "Bearer " + tempStaffToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("4. RBAC chặn STAFF leo thang đặc quyền gọi các API quản trị & tài chính (403 Forbidden)")
    void shouldEnforceAdminOnlyEndpointsAgainstStaffRole() throws Exception {
        mockMvc.perform(put("/api/orders/10")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customer_name\":\"A\",\"items\":\"1 Chăn to\",\"total_amount\":35000}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/orders/10/status")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newStatus\":\"COMPLETED\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/transactions")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"OUT\",\"amount\":50000,\"description\":\"Test\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/audit-logs")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("5. Data Minimization: Ẩn SĐT quản lý/nhân viên khác & ẩn phiếu chi OUT khỏi tài khoản STAFF")
    void shouldMaskOtherStaffPhonesAndHideExpensesFromStaff() throws Exception {
        when(jdbcTemplate.queryForList(contains("FROM users ORDER BY id ASC"))).thenReturn(List.of(
                Map.of("id", 1L, "name", "Quản lý Hoàng", "phone", "0367393784", "role", "ADMIN"),
                Map.of("id", 2L, "name", "Nhân viên Tuấn", "phone", "0988111222", "role", "STAFF")
        ));

        mockMvc.perform(get("/api/staff").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].phone").value("036****784"))
                .andExpect(jsonPath("$[1].phone").value("0988111222"));

        mockMvc.perform(get("/api/transactions?page=1&size=8&type=OUT")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    @Test
    @DisplayName("6. Anti-Price Tampering trên API công khai: Tự tính lại giá từ MySQL bất chấp client sửa estimate = 1đ")
    void shouldOverrideTamperedPublicBookingEstimateWithServerCatalogPrice() throws Exception {
        when(jdbcTemplate.queryForObject(contains("SELECT COUNT(*) FROM orders WHERE order_code = ?"), eq(Integer.class), any()))
                .thenReturn(0);
        when(jdbcTemplate.queryForObject(contains("SELECT COUNT(*) FROM saved_addresses"), eq(Integer.class), any(), any()))
                .thenReturn(1);
        when(jdbcTemplate.update(any(PreparedStatementCreator.class), any(KeyHolder.class))).thenReturn(1);

        String tamperedPayload = """
                {
                  "name": "Nguyễn Thu Hà",
                  "phone": "0912345678",
                  "address": "Xóm 1, Kha Lý",
                  "services": ["2 Chăn to + 1 Đệm 3 mảnh (5 phân)"],
                  "estimate": 1
                }
                """;

        // 2 * 35.000 + 1 * 105.000 = 175.000đ (bo qua estimate=1 bi sua)
        mockMvc.perform(post("/api/public/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(tamperedPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_amount").value(175000))
                .andExpect(jsonPath("$.customer_phone").value("091****678"));
    }

    @Test
    @DisplayName("7. Anti-Price Tampering nội bộ: Chặn STAFF sửa giá đơn lẻ nhưng chấp nhận đúng giá sỉ Đại lý (-5.000đ/món)")
    void shouldRejectTamperedStaffOrderPriceAndAllowValidWholesaleAgentPrice() throws Exception {
        when(jdbcTemplate.update(any(PreparedStatementCreator.class), any(KeyHolder.class))).thenReturn(1);

        // STAFF co tinh gui 2 Chan to voi gia 5.000d thay vi 70.000d -> Bi chan 400
        String tamperedRetail = """
                {
                  "customer_name": "Khách Lẻ A",
                  "customer_phone": "0987654321",
                  "address": "Kha Lý",
                  "items": "[KHÁCH LẺ] 2 Chăn to",
                  "total_amount": 5000
                }
                """;
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(tamperedRetail))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("70000")));

        // STAFF tao lo Dai ly 10 Chan to dung chiet khau (35.000 - 5.000) * 10 = 300.000d -> Hop le 200
        String validAgentBatch = """
                {
                  "customer_name": "Đại lý Cô Tâm",
                  "customer_phone": "0977888999",
                  "address": "Thọ Vân",
                  "items": "[ĐIỂM THU] 10 Chăn to",
                  "total_amount": 300000
                }
                """;
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validAgentBatch))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("8. Chống Race Condition nhân đôi phiếu thu: Chặn trả hàng lần 2 trên đơn đã COMPLETED (409 Conflict)")
    void shouldRejectDuplicateOrderCompletionWith409Conflict() throws Exception {
        when(jdbcTemplate.queryForList(contains("FOR UPDATE"), any(Object.class))).thenReturn(List.of(
                Map.of(
                        "id", 55L,
                        "order_code", "DH123456",
                        "customer_name", "Chị Hương",
                        "customer_phone", "0911222333",
                        "total_amount", 70000,
                        "status", "COMPLETED"
                )
        ));

        mockMvc.perform(put("/api/orders/55/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newStatus\":\"COMPLETED\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("9. GlobalExceptionHandler không bao giờ rò rỉ câu lệnh SQL hay tên bảng nội bộ ra HTTP 500")
    void shouldSanitizeDatabaseExceptionsInHttp500Response() throws Exception {
        when(jdbcTemplate.queryForList(anyString())).thenThrow(
                new BadSqlGrammarException("query", "SELECT password FROM users WHERE secret_col = 1", new SQLException("Unknown column 'secret_col'"))
        );

        mockMvc.perform(get("/api/inventory").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error", containsString("ERR-")))
                .andExpect(jsonPath("$.error", not(containsString("SELECT"))))
                .andExpect(jsonPath("$.error", not(containsString("secret_col"))))
                .andExpect(jsonPath("$.error", not(containsString("users"))));
    }

    @Test
    @DisplayName("10. ADMIN truy cập được Nhật ký kiểm toán bảo mật GET /api/audit-logs")
    void shouldAllowAdminToQuerySecurityAuditLogs() throws Exception {
        when(jdbcTemplate.queryForObject(contains("SELECT COUNT(*) FROM audit_logs"), eq(Integer.class), any(Object[].class)))
                .thenReturn(1);
        when(jdbcTemplate.queryForList(contains("FROM audit_logs"), any(Object[].class)))
                .thenReturn(List.of(Map.of("id", 1L, "action", "LOGIN_SUCCESS", "actor_role", "ADMIN")));

        mockMvc.perform(get("/api/audit-logs?page=1&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.content[0].action").value("LOGIN_SUCCESS"));
    }
}
