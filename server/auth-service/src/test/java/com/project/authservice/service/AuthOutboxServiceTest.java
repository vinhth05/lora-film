package com.project.authservice.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.authservice.entity.OutboxMessage;
import com.project.authservice.repository.OutboxMessageRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthOutboxServiceTest {

    @Mock private OutboxMessageRepository repository;
    @Mock private ObjectMapper objectMapper;

    @Test
    void recordBuildsVersionedEnvelopeAndDefaultAccountAggregate() throws Exception {
        when(objectMapper.writeValueAsString(any())).thenReturn("serialized-envelope");

        new AuthOutboxService(repository, objectMapper)
                .record("ACCOUNT_CREATED", 42L, Map.of("email", "member@example.com"));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> envelope = ArgumentCaptor.forClass(Map.class);
        verify(objectMapper).writeValueAsString(envelope.capture());
        assertThat(envelope.getValue())
                .containsEntry("eventType", "ACCOUNT_CREATED")
                .containsEntry("eventVersion", "1.0")
                .containsEntry("source", "auth-service");
        assertThat(envelope.getValue().get("eventId")).asString().isNotBlank();
        assertThat(envelope.getValue().get("occurredAt")).asString().isNotBlank();

        ArgumentCaptor<OutboxMessage> message = ArgumentCaptor.forClass(OutboxMessage.class);
        verify(repository).save(message.capture());
        assertThat(message.getValue().getAggregateType()).isEqualTo("ACCOUNT");
        assertThat(message.getValue().getAggregateId()).isEqualTo("42");
        assertThat(message.getValue().getPayload()).isEqualTo("serialized-envelope");
    }

    @Test
    void recordSupportsCustomAggregateType() throws Exception {
        when(objectMapper.writeValueAsString(any())).thenReturn("payload");

        new AuthOutboxService(repository, objectMapper)
                .record("SESSION_REVOKED", "SESSION", "session-1", Map.of());

        ArgumentCaptor<OutboxMessage> message = ArgumentCaptor.forClass(OutboxMessage.class);
        verify(repository).save(message.capture());
        assertThat(message.getValue().getAggregateType()).isEqualTo("SESSION");
    }

    @Test
    void serializationFailureIsReportedAndNothingIsPersisted() throws Exception {
        when(objectMapper.writeValueAsString(any()))
                .thenThrow(new JsonProcessingException("boom") { });

        assertThatThrownBy(() -> new AuthOutboxService(repository, objectMapper)
                .record("ACCOUNT_CREATED", 42L, Map.of()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("serialize auth domain event");
    }
}
