package com.lorafilm.booking.booking.service.impl;

import com.lorafilm.booking.booking.dto.BookingTicketDto;
import com.lorafilm.booking.booking.dto.response.TicketCheckInResponse;
import com.lorafilm.booking.booking.entity.BookingTicket;
import com.lorafilm.booking.booking.enums.TicketStatus;
import com.lorafilm.booking.booking.mapper.BookingTicketMapper;
import com.lorafilm.booking.booking.repository.BookingTicketRepository;
import com.lorafilm.booking.booking.service.EmployeeTicketCheckInService;
import com.lorafilm.booking.common.exception.BusinessException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
public class EmployeeTicketCheckInServiceImpl implements EmployeeTicketCheckInService {

    private final BookingTicketRepository ticketRepository;
    private final BookingTicketMapper ticketMapper;
    private final long earlyCheckInMinutes;

    public EmployeeTicketCheckInServiceImpl(
            BookingTicketRepository ticketRepository,
            BookingTicketMapper ticketMapper,
            @Value("${booking.ticket-check-in.early-minutes:60}") long earlyCheckInMinutes) {
        this.ticketRepository = ticketRepository;
        this.ticketMapper = ticketMapper;
        this.earlyCheckInMinutes = Math.max(0, earlyCheckInMinutes);
    }

    @Override
    @Transactional(readOnly = true)
    public TicketCheckInResponse verify(String reference) {
        BookingTicket ticket = ticketRepository.findByAnyReference(normalize(reference))
                .orElseThrow(() -> new BusinessException(
                        "TICKET_NOT_FOUND",
                        "Không tìm thấy vé tương ứng với mã đã quét",
                        HttpStatus.NOT_FOUND));
        Instant now = Instant.now();
        Eligibility eligibility = evaluate(ticket, now);
        return response(ticket, eligibility, now);
    }

    @Override
    @Transactional
    public TicketCheckInResponse checkIn(String reference) {
        BookingTicket ticket = ticketRepository.findByAnyReferenceForUpdate(normalize(reference))
                .orElseThrow(() -> new BusinessException(
                        "TICKET_NOT_FOUND",
                        "Không tìm thấy vé tương ứng với mã đã quét",
                        HttpStatus.NOT_FOUND));
        Instant now = Instant.now();
        Eligibility eligibility = evaluate(ticket, now);
        if (!eligibility.eligible()) {
            throw new BusinessException(
                    eligibility.code(),
                    eligibility.message(),
                    HttpStatus.CONFLICT);
        }

        ticket.setStatus(TicketStatus.USED);
        ticket.setUsedAt(now);
        BookingTicket saved = ticketRepository.save(ticket);
        return new TicketCheckInResponse(
                ticketMapper.toDto(saved),
                true,
                "CHECKED_IN",
                "Soát vé thành công. Khách có thể vào phòng chiếu.",
                now);
    }

    private String normalize(String reference) {
        if (reference == null || reference.isBlank()) {
            throw new BusinessException("TICKET_REFERENCE_REQUIRED", "Mã vé không được để trống");
        }
        return reference.trim();
    }

    private Eligibility evaluate(BookingTicket ticket, Instant now) {
        if (ticket.getStatus() == TicketStatus.USED) {
            return new Eligibility(false, "TICKET_ALREADY_USED", "Vé này đã được sử dụng trước đó.");
        }
        if (ticket.getStatus() == TicketStatus.CANCELLED) {
            return new Eligibility(false, "TICKET_CANCELLED", "Vé đã bị hủy và không còn hiệu lực.");
        }
        if (ticket.getStatus() == TicketStatus.REFUNDED) {
            return new Eligibility(false, "TICKET_REFUNDED", "Vé đã được hoàn tiền và không còn hiệu lực.");
        }
        if (ticket.getStatus() != TicketStatus.ACTIVE) {
            return new Eligibility(false, "TICKET_STATUS_INVALID", "Trạng thái vé không hợp lệ để soát.");
        }
        if (ticket.getShowtimeStart() == null && ticket.getShowtimeEnd() == null) {
            return new Eligibility(false, "TICKET_SHOWTIME_MISSING", "Vé chưa có đủ thông tin suất chiếu để soát.");
        }
        if (ticket.getShowtimeStart() != null
                && now.isBefore(ticket.getShowtimeStart().minusSeconds(earlyCheckInMinutes * 60))) {
            return new Eligibility(false, "TICKET_TOO_EARLY", "Chưa đến thời gian nhận khách của suất chiếu này.");
        }
        if (ticket.getShowtimeEnd() != null && now.isAfter(ticket.getShowtimeEnd())) {
            return new Eligibility(false, "TICKET_SHOWTIME_ENDED", "Suất chiếu của vé này đã kết thúc.");
        }
        return new Eligibility(true, "TICKET_VALID", "Vé hợp lệ và sẵn sàng để soát.");
    }

    private TicketCheckInResponse response(BookingTicket ticket, Eligibility eligibility, Instant now) {
        BookingTicketDto dto = ticketMapper.toDto(ticket);
        return new TicketCheckInResponse(
                dto,
                eligibility.eligible(),
                eligibility.code(),
                eligibility.message(),
                now);
    }

    private record Eligibility(boolean eligible, String code, String message) {
    }
}
