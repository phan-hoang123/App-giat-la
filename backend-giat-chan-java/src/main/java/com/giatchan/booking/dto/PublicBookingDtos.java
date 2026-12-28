package com.giatchan.booking.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

public final class PublicBookingDtos {
    private PublicBookingDtos() {}

    public record CreatePublicBookingRequest(
            @JsonProperty("website_url") String websiteUrl,
            @JsonProperty("customer_name") @JsonAlias("name") String customerName,
            @JsonProperty("customer_phone") @JsonAlias("phone") String customerPhone,
            String district,
            String address,
            @JsonProperty("pickup_date") @JsonAlias("date") String pickupDate,
            @JsonProperty("pickup_slot") @JsonAlias("slot") String pickupSlot,
            String note,
            Object services,
            String estimate,
            @JsonProperty("order_code") String orderCode
    ) {}
}
