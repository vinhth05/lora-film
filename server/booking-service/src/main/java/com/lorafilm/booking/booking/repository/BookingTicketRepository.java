package com.lorafilm.booking.booking.repository;

import com.lorafilm.booking.booking.entity.BookingTicket;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

@Repository
public interface BookingTicketRepository extends JpaRepository<BookingTicket, Long> {

    Optional<BookingTicket> findByPublicId(String publicId);

    Optional<BookingTicket> findByTicketCode(String ticketCode);

    @Query("""
            select ticket from BookingTicket ticket
            where lower(ticket.ticketCode) = lower(:reference)
               or lower(ticket.publicId) = lower(:reference)
               or lower(ticket.qrCode) = lower(:reference)
               or lower(ticket.barcode) = lower(:reference)
            """)
    Optional<BookingTicket> findByAnyReference(@Param("reference") String reference);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select ticket from BookingTicket ticket
            where lower(ticket.ticketCode) = lower(:reference)
               or lower(ticket.publicId) = lower(:reference)
               or lower(ticket.qrCode) = lower(:reference)
               or lower(ticket.barcode) = lower(:reference)
            """)
    Optional<BookingTicket> findByAnyReferenceForUpdate(@Param("reference") String reference);

    List<BookingTicket> findByBookingId(Long bookingId);
}
