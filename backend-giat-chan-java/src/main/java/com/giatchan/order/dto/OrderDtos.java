package com.giatchan.order.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public final class OrderDtos {
    private OrderDtos() {}

    public record CreateOrderRequest(
            @JsonProperty("order_code") String orderCode,
            @JsonProperty("customer_name") String customerName,
            @JsonProperty("customer_phone") String customerPhone,
            String address,
            String items,
            @JsonProperty("total_amount") String totalAmount
    ) {}

    public record UpdateOrderRequest(
            @JsonProperty("customer_name") String customerName,
            @JsonProperty("customer_phone") String customerPhone,
            String address,
            String items,
            @JsonProperty("total_amount") String totalAmount,
            @JsonProperty("merged_ids") List<Object> mergedIds
    ) {}

    public record UpdateOrderStatusRequest(String newStatus) {}

    public record ConfirmBookingRequest(
            @JsonProperty("customer_name") String customerName,
            @JsonProperty("customer_phone") String customerPhone,
            String address,
            String items,
            String newStatus,
            @JsonProperty("total_amount") String totalAmount
    ) {}
}
