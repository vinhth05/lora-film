package com.project.authservice.scheduler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.authservice.entity.OutboxMessage;
import com.project.authservice.repository.OutboxMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OutboxSchedulerTest {

    @Mock private OutboxMessageRepository repository;
    @Mock private KafkaTemplate<String, Object> kafkaTemplate;
    @Mock private ObjectMapper objectMapper;
    @Mock private JsonNode jsonNode;
    private OutboxScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new OutboxScheduler(repository, kafkaTemplate, objectMapper);
        ReflectionTestUtils.setField(scheduler, "accountLifecycleTopic", "account.lifecycle");
        ReflectionTestUtils.setField(scheduler, "authDomainTopic", "auth.domain");
    }

    @Test
    void emptyOutboxDoesNothing() {
        when(repository.findTop100ByProcessedFalseOrderByCreatedAtAsc()).thenReturn(List.of());

        scheduler.processOutboxMessages();

        verify(kafkaTemplate, never()).send(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any());
    }

    @Test
    void accountEventPublishesToLifecycleTopicAndMarksProcessed() throws Exception {
        OutboxMessage message = message("ACCOUNT_CREATED");
        when(repository.findTop100ByProcessedFalseOrderByCreatedAtAsc()).thenReturn(List.of(message));
        when(objectMapper.readTree("payload")).thenReturn(jsonNode);
        when(kafkaTemplate.send("account.lifecycle", "42", jsonNode))
                .thenReturn(CompletableFuture.completedFuture(null));

        scheduler.processOutboxMessages();

        verify(kafkaTemplate).send("account.lifecycle", "42", jsonNode);
        assertThat(message.isProcessed()).isTrue();
    }

    @Test
    void nonAccountEventPublishesToDomainTopic() throws Exception {
        OutboxMessage message = message("SESSION_REVOKED");
        when(repository.findTop100ByProcessedFalseOrderByCreatedAtAsc()).thenReturn(List.of(message));
        when(objectMapper.readTree("payload")).thenReturn(jsonNode);
        when(kafkaTemplate.send("auth.domain", "42", jsonNode))
                .thenReturn(CompletableFuture.completedFuture(null));

        scheduler.processOutboxMessages();

        verify(kafkaTemplate).send("auth.domain", "42", jsonNode);
        assertThat(message.isProcessed()).isTrue();
    }

    @Test
    void parsingFailureLeavesMessagePendingForRetry() throws Exception {
        OutboxMessage message = message("ACCOUNT_CREATED");
        when(repository.findTop100ByProcessedFalseOrderByCreatedAtAsc()).thenReturn(List.of(message));
        when(objectMapper.readTree("payload"))
                .thenThrow(new com.fasterxml.jackson.core.JsonProcessingException("bad json") { });

        scheduler.processOutboxMessages();

        assertThat(message.isProcessed()).isFalse();
        verify(kafkaTemplate, never()).send(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any());
    }

    private OutboxMessage message(String eventType) {
        OutboxMessage value = new OutboxMessage("ACCOUNT", "42", eventType, "payload");
        value.setId(1L);
        return value;
    }
}
