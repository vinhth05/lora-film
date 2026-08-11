package com.project.analyticsservice.domain.service;

import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.entity.FactPaymentRefund;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PerformanceAggregationServiceTest {

    private final PerformanceAggregationService service =
            new PerformanceAggregationService(new MetricMathService());

    @Test
    void aggregateGroupsBookingsAndJoinedRefundsByNonBlankKey() {
        FactBookingMetric first = booking("booking-1", "movie-1", "120", "20", 2);
        FactBookingMetric second = booking("booking-2", "movie-1", "50", null, 1);
        FactBookingMetric blankKey = booking("booking-3", " ", "999", "0", 9);
        FactPaymentRefund joinedRefund = refund("booking-1", "10");
        FactPaymentRefund orphanRefund = refund("missing-booking", "200");
        LinkedHashMap<String, FactBookingMetric> bookingByKey = new LinkedHashMap<>();
        bookingByKey.put("booking-1", first);
        bookingByKey.put("booking-2", second);
        bookingByKey.put("booking-3", blankKey);

        FactAnalysisService.FactBundle bundle = new FactAnalysisService.FactBundle(
                List.of(first, second, blankKey), List.of(),
                List.of(joinedRefund, orphanRefund), List.of(), List.of(), bookingByKey);

        var result = service.aggregate(bundle, FactBookingMetric::getMovieKey);

        assertThat(result).containsOnlyKeys("movie-1");
        var aggregate = result.get("movie-1");
        assertThat(aggregate.grossRevenue()).isEqualByComparingTo("170");
        assertThat(aggregate.discountAmount()).isEqualByComparingTo("20");
        assertThat(aggregate.refundAmount()).isEqualByComparingTo("10");
        assertThat(aggregate.netRevenue()).isEqualByComparingTo("140");
        assertThat(aggregate.bookingCount()).isEqualTo(2);
        assertThat(aggregate.ticketCount()).isEqualTo(3);
        assertThat(aggregate.refundBookingCount()).isEqualTo(1);
    }

    @Test
    void aggregateCanCreateKeyFromRefundedHistoricalBooking() {
        FactBookingMetric historical = booking("booking-old", "movie-old", "80", "0", 1);
        FactPaymentRefund refund = refund("booking-old", "15");

        FactAnalysisService.FactBundle bundle = new FactAnalysisService.FactBundle(
                List.of(), List.of(), List.of(refund), List.of(historical), List.of(refund),
                java.util.Map.of("booking-old", historical));

        var aggregate = service.aggregate(bundle, FactBookingMetric::getMovieKey).get("movie-old");

        assertThat(aggregate.bookings()).isEmpty();
        assertThat(aggregate.refundAmount()).isEqualByComparingTo("15");
        assertThat(aggregate.netRevenue()).isEqualByComparingTo("-15");
    }

    private FactBookingMetric booking(
            String bookingId, String movieKey, String gross, String discount, int tickets) {
        FactBookingMetric value = new FactBookingMetric();
        value.setBookingPublicId(bookingId);
        value.setMovieKey(movieKey);
        value.setGrossAmount(new BigDecimal(gross));
        value.setDiscountAmount(discount == null ? null : new BigDecimal(discount));
        value.setTicketCount(tickets);
        return value;
    }

    private FactPaymentRefund refund(String bookingId, String amount) {
        FactPaymentRefund value = new FactPaymentRefund();
        value.setBookingPublicId(bookingId);
        value.setRefundAmount(new BigDecimal(amount));
        return value;
    }
}
