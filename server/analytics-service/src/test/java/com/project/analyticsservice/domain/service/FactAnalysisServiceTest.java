package com.project.analyticsservice.domain.service;

import com.project.analyticsservice.entity.FactBookingCancellation;
import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.entity.FactPaymentRefund;
import com.project.analyticsservice.repository.FactBookingCancellationRepository;
import com.project.analyticsservice.repository.FactBookingMetricRepository;
import com.project.analyticsservice.repository.FactPaymentRefundRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FactAnalysisServiceTest {

    @Mock private FactBookingMetricRepository bookingRepository;
    @Mock private FactBookingCancellationRepository cancellationRepository;
    @Mock private FactPaymentRefundRepository refundRepository;

    @Test
    void loadBuildsBundleAndKeepsLatestSnapshotPerBooking() {
        LocalDate date = LocalDate.of(2026, 8, 6);
        FactBookingMetric oldSnapshot = booking("booking-1", Instant.parse("2026-08-06T01:00:00Z"));
        FactBookingMetric latestSnapshot = booking("booking-1", Instant.parse("2026-08-06T02:00:00Z"));
        FactBookingMetric other = booking("booking-2", Instant.parse("2026-08-06T03:00:00Z"));
        FactBookingCancellation cancellation = new FactBookingCancellation();
        FactPaymentRefund currentRefund = new FactPaymentRefund();
        FactPaymentRefund historicalRefund = new FactPaymentRefund();
        when(bookingRepository.findAllByBusinessDate(date)).thenReturn(List.of(latestSnapshot));
        when(bookingRepository.findAllByBusinessDateLessThanEqual(date))
                .thenReturn(List.of(oldSnapshot, latestSnapshot, other));
        when(cancellationRepository.findAllByBusinessDate(date)).thenReturn(List.of(cancellation));
        when(refundRepository.findAllByRefundDate(date)).thenReturn(List.of(currentRefund));
        when(refundRepository.findAllByRefundDateLessThanEqual(date)).thenReturn(List.of(historicalRefund));

        FactAnalysisService.FactBundle bundle = service().load(date);

        assertThat(bundle.bookings()).containsExactly(latestSnapshot);
        assertThat(bundle.cancellations()).containsExactly(cancellation);
        assertThat(bundle.refunds()).containsExactly(currentRefund);
        assertThat(bundle.historicalRefunds()).containsExactly(historicalRefund);
        assertThat(bundle.bookingByKey()).hasSize(2);
        assertThat(bundle.bookingByKey().get("booking-1")).isSameAs(latestSnapshot);
    }

    @Test
    void occupancyUsesMaximumCapacityPerShowtimeAndCapsAtOne() {
        FactBookingMetric first = showtime("showtime-1", 100, 60);
        FactBookingMetric duplicateCapacity = showtime("showtime-1", 80, 60);
        FactBookingMetric second = showtime("showtime-2", 20, 30);
        FactBookingMetric missingShowtime = showtime(" ", 999, 999);

        BigDecimal occupancy = service().occupancyRate(
                List.of(first, duplicateCapacity, second, missingShowtime));

        assertThat(occupancy).isEqualByComparingTo("1.000000");
    }

    @Test
    void occupancyReturnsZeroWithoutValidCapacity() {
        assertThat(service().occupancyRate(List.of(showtime("showtime-1", 0, 2))))
                .isEqualByComparingTo("0.000000");
    }

    @Test
    void completenessTreatsBlankUnknownAndNaAsMissing() {
        FactBookingMetric complete = new FactBookingMetric();
        complete.setMovieKey("movie-1");
        complete.setCinemaPublicId("cinema-1");
        complete.setUserPublicId("user-1");
        complete.setShowtimePublicId("showtime-1");
        complete.setAvailableSeats(100);
        complete.setMembershipTier("GOLD");
        complete.setPaymentMethod("CARD");
        FactBookingMetric missing = new FactBookingMetric();
        missing.setMovieKey("UNKNOWN");
        missing.setCinemaPublicId("N/A");
        missing.setUserPublicId(" ");
        missing.setShowtimePublicId("showtime-2");
        missing.setAvailableSeats(null);
        missing.setMembershipTier(null);
        missing.setPaymentMethod("CARD");

        assertThat(service().completeness(List.of(complete, missing)))
                .isEqualByComparingTo("0.583333");
        assertThat(service().completeness(List.of()))
                .isEqualByComparingTo("1.000000");
    }

    private FactAnalysisService service() {
        return new FactAnalysisService(
                bookingRepository, cancellationRepository, refundRepository, new MetricMathService());
    }

    private FactBookingMetric booking(String bookingId, Instant occurredAt) {
        FactBookingMetric value = new FactBookingMetric();
        value.setBookingPublicId(bookingId);
        value.setOccurredAt(occurredAt);
        return value;
    }

    private FactBookingMetric showtime(String showtimeId, int capacity, int tickets) {
        FactBookingMetric value = new FactBookingMetric();
        value.setShowtimePublicId(showtimeId);
        value.setAvailableSeats(capacity);
        value.setTicketCount(tickets);
        return value;
    }
}
