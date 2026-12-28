package com.giatchan.inventory.controller;

import com.giatchan.common.util.RequestAuthUtils;
import com.giatchan.inventory.dto.InventoryDtos.RestockRequest;
import com.giatchan.inventory.service.InventoryService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

    private final InventoryService inventoryService;

    public InventoryController(InventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    @GetMapping
    public ResponseEntity<?> getInventory() {
        return ResponseEntity.ok(inventoryService.getInventory());
    }

    @PutMapping("/{id}/restock")
    public ResponseEntity<?> restock(@PathVariable("id") Long id, @RequestBody RestockRequest body, HttpServletRequest request) {
        RequestAuthUtils.requireAdmin(request, "Chỉ Quản lý (ADMIN) mới được nhập kho vật tư!");
        return ResponseEntity.ok(inventoryService.restock(id, body));
    }

    @PutMapping("/{id}/consume")
    public ResponseEntity<?> consume(@PathVariable("id") Long id, HttpServletRequest request) {
        RequestAuthUtils.requireAdmin(request, "Chỉ Quản lý (ADMIN) mới được xuất trừ kho vật tư!");
        return ResponseEntity.ok(inventoryService.consume(id));
    }
}
