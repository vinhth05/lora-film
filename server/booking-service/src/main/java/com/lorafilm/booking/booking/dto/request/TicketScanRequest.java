package com.lorafilm.booking.booking.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TicketScanRequest(
        @NotBlank(message = "Mã vé không được để trống")
        @Size(max = 512, message = "Mã vé không hợp lệ")
        String reference) {
}
