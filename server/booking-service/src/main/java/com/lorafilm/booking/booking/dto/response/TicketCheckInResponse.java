package com.lorafilm.booking.booking.dto.response;

import com.lorafilm.booking.booking.dto.BookingTicketDto;

import java.time.Instant;

public record TicketCheckInResponse(
        BookingTicketDto ticket,
        boolean eligible,
        String validationCode,
        String message,
        Instant checkedAt) {
}
