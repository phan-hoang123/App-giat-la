package com.giatchan.inventory.service;

import com.giatchan.common.exception.ApiException;
import com.giatchan.inventory.dto.InventoryDtos.RestockRequest;
import com.giatchan.inventory.repository.InventoryRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class InventoryService {
    private final InventoryRepository inventoryRepository;

    public InventoryService(InventoryRepository inventoryRepository) {
        this.inventoryRepository = inventoryRepository;
    }

    public List<Map<String, Object>> getInventory() {
        return inventoryRepository.findAll();
    }

    public Map<String, Object> restock(Long id, RestockRequest req) {
        int added;
        try {
            added = Integer.parseInt(String.valueOf(req != null ? req.addedAmount() : null).trim());
        } catch (Exception e) {
            throw ApiException.badRequest("Số lượng nhập kho không hợp lệ!");
        }
        if (added <= 0 || added > 10000) {
            throw ApiException.badRequest("Số lượng nhập kho phải từ 1 đến 10.000!");
        }
        if (inventoryRepository.restock(id, added) == 0) {
            throw ApiException.notFound("Không tìm thấy vật tư trong kho!");
        }
        return Map.of("message", "Đã nhập kho thành công!");
    }

    public Map<String, Object> consume(Long id) {
        if (inventoryRepository.consumeOne(id) == 0) {
            throw ApiException.notFound("Không tìm thấy vật tư trong kho!");
        }
        return Map.of("message", "Đã trừ kho thành công!");
    }
}
