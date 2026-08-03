package com.lorafilm.booking.service;

import com.lorafilm.booking.booking.entity.BookingTicket;
import com.lorafilm.booking.booking.enums.TicketStatus;
import com.lorafilm.booking.booking.mapper.BookingTicketMapper;
import com.lorafilm.booking.booking.repository.BookingTicketRepository;
import com.lorafilm.booking.booking.service.impl.EmployeeTicketCheckInServiceImpl;
import com.lorafilm.booking.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmployeeTicketCheckInServiceTest {

    @Mock
    private BookingTicketRepository ticketRepository;

    private EmployeeTicketCheckInServiceImpl service;
    private BookingTicket ticket;

    @BeforeEach
    void setUp() {
        service = new EmployeeTicketCheckInServiceImpl(
                ticketRepository,
                new BookingTicketMapper(),
                60);
        ticket = new BookingTicket();
        ticket.setId(10L);
        ticket.setPublicId("550e8400-e29b-41d4-a716-446655440000");
        ticket.setTicketCode("TK-LORAFILM-001-A1");
        ticket.setQrCode("qr-token");
        ticket.setBarcode("LF-BARCODE");
        ticket.setSeatId(1L);
        ticket.setSeatLabel("A1");
        ticket.setStatus(TicketStatus.ACTIVE);
        ticket.setShowtimeStart(Instant.now().minusSeconds(300));
        ticket.setShowtimeEnd(Instant.now().plusSeconds(7_200));
    }

    @Test
    void verifyReturnsEligibleWithoutConsumingTicket() {
        when(ticketRepository.findByAnyReference("qr-token")).thenReturn(Optional.of(ticket));

        var response = service.verify(" qr-token ");

        assertTrue(response.eligible());
        assertEquals("TICKET_VALID", response.validationCode());
        assertEquals(TicketStatus.ACTIVE, ticket.getStatus());
    }

    @Test
    void checkInMarksTicketUsedInsideLockedLookup() {
        when(ticketRepository.findByAnyReferenceForUpdate("TK-LORAFILM-001-A1"))
                .thenReturn(Optional.of(ticket));
        when(ticketRepository.save(any(BookingTicket.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.checkIn("TK-LORAFILM-001-A1");

        assertTrue(response.eligible());
        assertEquals("CHECKED_IN", response.validationCode());
        assertEquals(TicketStatus.USED, ticket.getStatus());
        assertTrue(ticket.getUsedAt() != null);
        verify(ticketRepository).save(ticket);
    }

    @Test
    void checkInRejectsAnAlreadyUsedTicket() {
        ticket.setStatus(TicketStatus.USED);
        when(ticketRepository.findByAnyReferenceForUpdate("LF-BARCODE"))
                .thenReturn(Optional.of(ticket));

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> service.checkIn("LF-BARCODE"));

        assertEquals("TICKET_ALREADY_USED", exception.getErrorCode());
    }

    @Test
    void verifyReportsTooEarlyBeforeConfiguredAdmissionWindow() {
        ticket.setShowtimeStart(Instant.now().plusSeconds(7_200));
        ticket.setShowtimeEnd(Instant.now().plusSeconds(14_400));
        when(ticketRepository.findByAnyReference("qr-token")).thenReturn(Optional.of(ticket));

        var response = service.verify("qr-token");

        assertFalse(response.eligible());
        assertEquals("TICKET_TOO_EARLY", response.validationCode());
    }

    @Test
    void verifyReturnsNotFoundForUnknownReference() {
        when(ticketRepository.findByAnyReference("unknown")).thenReturn(Optional.empty());

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> service.verify("unknown"));

        assertEquals("TICKET_NOT_FOUND", exception.getErrorCode());
    }
}
