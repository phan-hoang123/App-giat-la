package com.giatchan.inventory.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public final class InventoryDtos {
    private InventoryDtos() {}

    public record RestockRequest(@JsonProperty("added_amount") String addedAmount) {}
}
