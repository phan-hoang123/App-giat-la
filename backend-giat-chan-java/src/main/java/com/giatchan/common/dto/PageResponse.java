package com.giatchan.common.dto;

import java.util.List;

public record PageResponse<T>(
        List<T> content,
        int page,
        int size,
        int totalItems,
        int totalPages
) {
    public static <T> PageResponse<T> of(List<T> content, int page, int size, int totalItems) {
        int totalPages = (int) Math.ceil((double) totalItems / size);
        return new PageResponse<>(content, page, size, totalItems, totalPages);
    }

    public static <T> PageResponse<T> empty(int page, int size) {
        return new PageResponse<>(List.of(), page, size, 0, 1);
    }
}
