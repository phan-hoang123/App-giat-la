package com.giatchan.customer.dto;

public final class CustomerDtos {
    private CustomerDtos() {}

    public record AddAddressRequest(String phone, String text) {}
}
