package com.project.analyticsservice.domain.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.analyticsservice.entity.FactBookingCancellation;
import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.entity.FactPaymentRefund;
import com.project.analyticsservice.entity.ProcessedAnalyticsEvent;
import com.project.analyticsservice.exception.NonRetryableAnalyticsEventException;
import com.project.analyticsservice.kafka.event.BookingCancelledEvent;
import com.project.analyticsservice.kafka.event.PaymentRefundedEvent;
import com.project.analyticsservice.kafka.event.PaymentSucceededEvent;
import com.project.analyticsservice.repository.FactBookingCancellationRepository;
import com.project.analyticsservice.repository.FactBookingMetricRepository;
import com.project.analyticsservice.repository.FactPaymentRefundRepository;
import com.project.analyticsservice.repository.ProcessedAnalyticsEventRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FactIngestionDomainServiceTest {

    @Mock private ObjectMapper objectMapper;
    @Mock private EventValidationService validationService;
    @Mock private PayloadHashService payloadHashService;
    @Mock private ProcessedAnalyticsEventRepository processedEventRepository;
    @Mock private FactBookingMetricRepository bookingFactRepository;
    @Mock private FactBookingCancellationRepository cancellationFactRepository;
    @Mock private FactPaymentRefundRepository refundFactRepository;

    @Test
    void ingestPaymentSucceededMapsCanonicalFactAndSourceMetadata() throws Exception {
        String payload = "payment-json";
        PaymentSucceededEvent event = paymentSucceeded(17L, " movie-public ");
        EventSourceMetadata metadata = new EventSourceMetadata(
                "payment.success", 2, 88L, "corr-1", "trace-1",
                Instant.parse("2026-08-09T01:01:00Z"));
        when(objectMapper.readValue(payload, PaymentSucceededEvent.class)).thenReturn(event);
        when(processedEventRepository.findByEventId("event-payment")).thenReturn(Optional.empty());
        when(payloadHashService.sha256(payload)).thenReturn("payload-hash");

        service().ingestPaymentSucceeded(payload, metadata);

        ArgumentCaptor<ProcessedAnalyticsEvent> processed =
                ArgumentCaptor.forClass(ProcessedAnalyticsEvent.class);
        verify(processedEventRepository).saveAndFlush(processed.capture());
        assertThat(processed.getValue().getEventType()).isEqualTo("PAYMENT_SUCCEEDED");
        assertThat(processed.getValue().getSourceTopic()).isEqualTo("payment.success");
        assertThat(processed.getValue().getSourceOffset()).isEqualTo(88L);
        assertThat(processed.getValue().getPayloadHash()).isEqualTo("payload-hash");

        ArgumentCaptor<FactBookingMetric> fact = ArgumentCaptor.forClass(FactBookingMetric.class);
        verify(bookingFactRepository).save(fact.capture());
        assertThat(fact.getValue().getMovieKey()).isEqualTo("17");
        assertThat(fact.getValue().getMovieTitle()).isEqualTo("Movie title");
        assertThat(fact.getValue().getMembershipTier()).isEqualTo("GOLD");
        assertThat(fact.getValue().getPaymentMethod()).isEqualTo("CARD");
        assertThat(fact.getValue().getGrossAmount()).isEqualByComparingTo("120");
        assertThat(fact.getValue().getNetRevenue()).isEqualByComparingTo("100");
        assertThat(fact.getValue().getBusinessDate()).isEqualTo(LocalDate.of(2026, 8, 9));
        verify(validationService).validate(event);
    }

    @Test
    void duplicateWithSamePayloadHashIsIdempotent() throws Exception {
        String payload = "same-json";
        PaymentSucceededEvent event = paymentSucceeded(17L, "movie-public");
        ProcessedAnalyticsEvent existing = new ProcessedAnalyticsEvent();
        existing.setPayloadHash("same-hash");
        when(objectMapper.readValue(payload, PaymentSucceededEvent.class)).thenReturn(event);
        when(processedEventRepository.findByEventId("event-payment"))
                .thenReturn(Optional.of(existing));
        when(payloadHashService.sha256(payload)).thenReturn("same-hash");

        service().ingestPaymentSucceeded(payload);

        verify(processedEventRepository, never()).saveAndFlush(org.mockito.ArgumentMatchers.any());
        verify(bookingFactRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void duplicateEventIdWithDifferentPayloadIsRejected() throws Exception {
        String payload = "changed-json";
        ProcessedAnalyticsEvent existing = new ProcessedAnalyticsEvent();
        existing.setPayloadHash("old-hash");
        when(objectMapper.readValue(payload, PaymentSucceededEvent.class))
                .thenReturn(paymentSucceeded(17L, "movie-public"));
        when(processedEventRepository.findByEventId("event-payment"))
                .thenReturn(Optional.of(existing));
        when(payloadHashService.sha256(payload)).thenReturn("new-hash");

        assertThatThrownBy(() -> service().ingestPaymentSucceeded(payload))
                .isInstanceOf(NonRetryableAnalyticsEventException.class)
                .hasMessageContaining("reused");
    }

    @Test
    void paymentWithoutMovieIdentifiersIsRejected() throws Exception {
        String payload = "missing-movie";
        when(objectMapper.readValue(payload, PaymentSucceededEvent.class))
                .thenReturn(paymentSucceeded(null, " "));
        when(processedEventRepository.findByEventId("event-payment")).thenReturn(Optional.empty());
        when(payloadHashService.sha256(payload)).thenReturn("hash");

        assertThatThrownBy(() -> service().ingestPaymentSucceeded(payload))
                .isInstanceOf(NonRetryableAnalyticsEventException.class)
                .hasMessageContaining("moviePublicId");
        verify(bookingFactRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void ingestBookingCancelledUsesNumericFallbackAndBusinessTimezone() throws Exception {
        String payload = "cancel-json";
        BookingCancelledEvent event = new BookingCancelledEvent(
                "event-cancel", "BOOKING_CANCELLED", "v1", "booking-service",
                Instant.parse("2026-08-08T18:00:00Z"), 55L, " ",
                " confirmed ", "CANCELLED", "customer request");
        when(objectMapper.readValue(payload, BookingCancelledEvent.class)).thenReturn(event);
        when(processedEventRepository.findByEventId("event-cancel")).thenReturn(Optional.empty());
        when(payloadHashService.sha256(payload)).thenReturn("hash");

        service().ingestBookingCancelled(payload);

        ArgumentCaptor<FactBookingCancellation> captor =
                ArgumentCaptor.forClass(FactBookingCancellation.class);
        verify(cancellationFactRepository).save(captor.capture());
        assertThat(captor.getValue().getBookingKey()).isEqualTo("55");
        assertThat(captor.getValue().getPreviousStatus()).isEqualTo("CONFIRMED");
        assertThat(captor.getValue().getBusinessDate()).isEqualTo(LocalDate.of(2026, 8, 9));
    }

    @Test
    void ingestPaymentRefundedMapsRefundFact() throws Exception {
        String payload = "refund-json";
        PaymentRefundedEvent event = new PaymentRefundedEvent(
                "event-refund", "v1", "PAYMENT_REFUNDED", "payment-service",
                "payment-1", "booking-1", new BigDecimal("25"), "VND",
                Instant.parse("2026-08-08T18:30:00Z"));
        when(objectMapper.readValue(payload, PaymentRefundedEvent.class)).thenReturn(event);
        when(processedEventRepository.findByEventId("event-refund")).thenReturn(Optional.empty());
        when(payloadHashService.sha256(payload)).thenReturn("hash");

        service().ingestPaymentRefunded(payload);

        ArgumentCaptor<FactPaymentRefund> captor = ArgumentCaptor.forClass(FactPaymentRefund.class);
        verify(refundFactRepository).save(captor.capture());
        assertThat(captor.getValue().getBookingPublicId()).isEqualTo("booking-1");
        assertThat(captor.getValue().getRefundAmount()).isEqualByComparingTo("25");
        assertThat(captor.getValue().getRefundDate()).isEqualTo(LocalDate.of(2026, 8, 9));
    }

    @Test
    void malformedJsonBecomesNonRetryableEvent() throws Exception {
        when(objectMapper.readValue("bad-json", PaymentRefundedEvent.class))
                .thenThrow(new JsonProcessingException("bad") { });

        assertThatThrownBy(() -> service().ingestPaymentRefunded("bad-json"))
                .isInstanceOf(NonRetryableAnalyticsEventException.class)
                .hasMessageContaining("Malformed");
    }

    private FactIngestionDomainService service() {
        return new FactIngestionDomainService(
                objectMapper, validationService, payloadHashService, processedEventRepository,
                bookingFactRepository, cancellationFactRepository, refundFactRepository,
                "Asia/Ho_Chi_Minh");
    }

    private PaymentSucceededEvent paymentSucceeded(Long movieId, String moviePublicId) {
        return new PaymentSucceededEvent(
                "event-payment", "v1", "payment-1", "booking-1", "vnpay",
                new BigDecimal("100"), "VND", Instant.parse("2026-08-08T18:00:00Z"),
                movieId, moviePublicId, " Movie title ", " showtime-1 ", " cinema-1 ",
                " Cinema 1 ", " auditorium-1 ", 2, 100,
                new BigDecimal("100"), new BigDecimal("20"), new BigDecimal("20"),
                new BigDecimal("100"), " user-1 ", " promo-1 ", " Promotion ",
                " gold ", " card ", Instant.parse("2026-08-09T02:00:00Z"), " 2D ");
    }
}
