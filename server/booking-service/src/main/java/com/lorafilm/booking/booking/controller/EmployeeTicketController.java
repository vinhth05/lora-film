package com.lorafilm.booking.booking.controller;

import com.lorafilm.booking.booking.dto.request.TicketScanRequest;
import com.lorafilm.booking.booking.dto.response.TicketCheckInResponse;
import com.lorafilm.booking.booking.service.EmployeeTicketCheckInService;
import com.lorafilm.booking.common.response.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/employee/tickets")
@PreAuthorize("hasAnyRole('EMPLOYEE', 'STAFF', 'SUPERVISOR', 'ADMIN') or hasAuthority('PERM_CHECKIN')")
@Tag(name = "Employee Ticket Check-in API", description = "Verify and admit issued cinema tickets")
@SecurityRequirement(name = "bearerAuth")
public class EmployeeTicketController {

    private final EmployeeTicketCheckInService ticketCheckInService;

    public EmployeeTicketController(EmployeeTicketCheckInService ticketCheckInService) {
        this.ticketCheckInService = ticketCheckInService;
    }

    @PostMapping("/verify")
    @Operation(summary = "Verify a ticket without consuming it")
    public ResponseEntity<ApiResponse<TicketCheckInResponse>> verify(
            @Valid @RequestBody TicketScanRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Đã xác minh vé",
                ticketCheckInService.verify(request.reference())));
    }

    @PostMapping("/check-in")
    @Operation(summary = "Consume an eligible ticket and mark it as used")
    public ResponseEntity<ApiResponse<TicketCheckInResponse>> checkIn(
            @Valid @RequestBody TicketScanRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Soát vé thành công",
                ticketCheckInService.checkIn(request.reference())));
    }
}
