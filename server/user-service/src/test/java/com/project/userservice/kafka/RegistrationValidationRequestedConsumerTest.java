package com.project.userservice.kafka;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.userservice.dto.ReservationResult;
import com.project.userservice.repository.UserRepository;
import com.project.userservice.service.impl.ReservationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.support.Acknowledgment;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RegistrationValidationRequestedConsumerTest {

    private static final String MESSAGE = """
            {
              "eventId": "event-1",
              "eventType": "REGISTRATION_VALIDATION_REQUESTED",
              "data": {
                "requestId": "request-1",
                "email": "test@example.com",
                "phoneNumber": "0901234567",
                "cccd": "092205006789"
              }
            }
            """;

    @Mock private UserRepository userRepository;
    @Mock private ReservationService reservationService;
    @Mock private UserEventPublisher eventPublisher;
    @Mock private Acknowledgment acknowledgment;

    private RegistrationValidationRequestedConsumer consumer;

    @BeforeEach
    void setUp() {
        consumer = new RegistrationValidationRequestedConsumer(
                userRepository, reservationService, eventPublisher, new ObjectMapper());
    }

    @Test
    void acknowledgesDuplicateResultAfterPublishingIt() {
        when(userRepository.existsByPhoneNumber("0901234567")).thenReturn(true);

        consumer.consume(MESSAGE, acknowledgment);

        verify(eventPublisher).publishRegistrationValidationResult(
                "request-1", "FAILED", "PHONE_NUMBER_ALREADY_EXISTS", null);
        verify(acknowledgment).acknowledge();
        verify(reservationService, never()).reserve(any(), any(), any(), any(Duration.class));
    }

    @Test
    void acknowledgesSuccessfulValidationAfterPublishingIt() {
        when(reservationService.reserve(
                eq("0901234567"), eq("092205006789"), eq("request-1"), any(Duration.class)))
                .thenReturn(new ReservationResult(true, null, null));

        consumer.consume(MESSAGE, acknowledgment);

        verify(eventPublisher).publishRegistrationValidationResult(
                "request-1", "SUCCESS", null, null);
        verify(acknowledgment).acknowledge();
    }

    @Test
    void doesNotAcknowledgeWhenPublishingFails() {
        when(userRepository.existsByPhoneNumber("0901234567")).thenReturn(true);
        doThrow(new IllegalStateException("Kafka unavailable"))
                .when(eventPublisher)
                .publishRegistrationValidationResult(
                        "request-1", "FAILED", "PHONE_NUMBER_ALREADY_EXISTS", null);

        assertThrows(IllegalStateException.class,
                () -> consumer.consume(MESSAGE, acknowledgment));

        verify(acknowledgment, never()).acknowledge();
    }
}
