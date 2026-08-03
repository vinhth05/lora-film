package com.lorafilm.booking.booking.service;

import com.lorafilm.booking.booking.dto.response.TicketCheckInResponse;

public interface EmployeeTicketCheckInService {

    TicketCheckInResponse verify(String reference);

    TicketCheckInResponse checkIn(String reference);
}
