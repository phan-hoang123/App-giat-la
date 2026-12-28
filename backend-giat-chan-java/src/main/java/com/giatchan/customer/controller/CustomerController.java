package com.giatchan.customer.controller;

import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.customer.dto.CustomerDtos.AddAddressRequest;
import com.giatchan.customer.service.CustomerService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class CustomerController {

    private final CustomerService customerService;

    public CustomerController(CustomerService customerService) {
        this.customerService = customerService;
    }

    @GetMapping("/addresses")
    public ResponseEntity<?> getAddresses(@RequestParam("phone") String phone) {
        return ResponseEntity.ok(customerService.getAddresses(phone));
    }

    @PostMapping("/addresses")
    public ResponseEntity<?> addAddress(@RequestBody AddAddressRequest body) {
        return ResponseEntity.ok(customerService.addAddress(body));
    }

    @GetMapping("/customers")
    public ResponseEntity<?> getCustomersSummary(HttpServletRequest request) {
        return ResponseEntity.ok(customerService.getCustomersSummary(RequestAuthUtils.isAdmin(request)));
    }
}
