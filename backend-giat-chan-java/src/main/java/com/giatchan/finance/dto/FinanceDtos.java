package com.giatchan.finance.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public final class FinanceDtos {
    private FinanceDtos() {}

    public record CreateTransactionRequest(
            String type,
            String amount,
            String description,
            @JsonProperty("trans_code") String transCode
    ) {}

    public record PriceItemRequest(String name, String price) {}
    public record UpdatePricesRequest(List<PriceItemRequest> prices) {}
}
