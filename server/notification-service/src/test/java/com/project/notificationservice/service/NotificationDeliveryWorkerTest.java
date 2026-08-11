package com.project.notificationservice.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.notificationservice.domain.NotificationTypes.Category;
import com.project.notificationservice.domain.NotificationTypes.Channel;
import com.project.notificationservice.domain.NotificationTypes.DeliveryStatus;
import com.project.notificationservice.domain.NotificationTypes.FailureCategory;
import com.project.notificationservice.domain.NotificationTypes.RequestStatus;
import com.project.notificationservice.domain.NotificationTypes.TemplateStatus;
import com.project.notificationservice.entity.NotificationDelivery;
import com.project.notificationservice.entity.NotificationRecipient;
import com.project.notificationservice.entity.NotificationRequest;
import com.project.notificationservice.provider.NotificationChannelSender;
import com.project.notificationservice.provider.NotificationChannelSender.DeliveryResult;
import com.project.notificationservice.provider.NotificationSenderResolver;
import com.project.notificationservice.repository.NotificationDeadLetterRepository;
import com.project.notificationservice.repository.NotificationDeliveryAttemptRepository;
import com.project.notificationservice.repository.NotificationDeliveryRepository;
import com.project.notificationservice.repository.NotificationOutboxRepository;
import com.project.notificationservice.repository.NotificationRecipientRepository;
import com.project.notificationservice.repository.NotificationRequestRepository;
import com.project.notificationservice.template.SafeTemplateRenderer;
import com.project.notificationservice.template.TemplatePayloadAdapter;
import com.project.notificationservice.template.TemplateRegistry;
import com.project.notificationservice.template.TemplateRegistry.RenderedTemplate;
import com.project.notificationservice.template.TemplateRegistry.TemplateDocument;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationDeliveryWorkerTest {

    @Mock private NotificationRequestRepository requestRepository;
    @Mock private NotificationRecipientRepository recipientRepository;
    @Mock private NotificationDeliveryRepository deliveryRepository;
    @Mock private NotificationDeliveryAttemptRepository attemptRepository;
    @Mock private NotificationDeadLetterRepository deadLetterRepository;
    @Mock private NotificationOutboxRepository outboxRepository;
    @Mock private TemplateRegistry templateRegistry;
    @Mock private SafeTemplateRenderer renderer;
    @Mock private TemplatePayloadAdapter payloadAdapter;
    @Mock private NotificationSenderResolver senderResolver;
    @Mock private RecipientCryptoService cryptoService;
    @Mock private NotificationChannelSender sender;

    private NotificationDeliveryWorker worker;

    @BeforeEach
    void setUp() {
        worker = new NotificationDeliveryWorker(
                requestRepository, recipientRepository, deliveryRepository, attemptRepository,
                deadLetterRepository, outboxRepository, templateRegistry, renderer, payloadAdapter,
                senderResolver, cryptoService, new ObjectMapper(), new SimpleMeterRegistry(), 10, 2);
    }

    @Test
    void pollsDueDeliveriesUsingConfiguredBatchSize() {
        when(deliveryRepository.findDue(any(), any(), any(Pageable.class))).thenReturn(List.of());

        worker.deliverDueNotifications();

        verify(deliveryRepository).findDue(any(), any(), any(Pageable.class));
        verify(requestRepository, never()).findById(any());
    }

    @Test
    void missingRequestOrRecipientFailsWithoutRetry() {
        NotificationDelivery delivery = delivery();
        when(deliveryRepository.findDue(any(), any(), any(Pageable.class))).thenReturn(List.of(delivery));
        when(requestRepository.findById(10L)).thenReturn(Optional.empty());
        when(recipientRepository.findById(20L)).thenReturn(Optional.empty());

        worker.deliverDueNotifications();

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.FAILED);
        assertThat(delivery.getFailureCategory()).isEqualTo(FailureCategory.PAYLOAD_ERROR);
        assertThat(delivery.getFailureCode()).isEqualTo("DELIVERY_RELATION_MISSING");
        assertThat(delivery.getAttemptCount()).isEqualTo(1);
        verify(attemptRepository).save(any());
    }

    @Test
    void cancelledRequestCancelsDeliveryWithoutCallingProvider() {
        NotificationDelivery delivery = delivery();
        NotificationRequest request = request();
        request.setStatus(RequestStatus.CANCELLED);
        NotificationRecipient recipient = recipient();
        stubDue(delivery, request, recipient);

        worker.deliverDueNotifications();

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.CANCELLED);
        verify(senderResolver, never()).resolve(any());
        verify(attemptRepository, never()).save(any());
    }

    @Test
    void successfulProviderResultCompletesDeliveryAndRequest() {
        NotificationDelivery delivery = delivery();
        NotificationRequest request = request();
        NotificationRecipient recipient = recipient();
        stubPreparedDelivery(delivery, request, recipient);
        when(sender.send(any())).thenReturn(DeliveryResult.success("smtp", "provider-1"));
        when(deliveryRepository.findByNotificationRequestIdOrderByCreatedAtAsc(1L))
                .thenReturn(List.of(delivery));

        worker.deliverDueNotifications();

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.SENT);
        assertThat(delivery.getProviderMessageId()).isEqualTo("provider-1");
        assertThat(delivery.getAttemptCount()).isEqualTo(1);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.COMPLETED);
        verify(attemptRepository).save(any());
        verify(outboxRepository).save(any());
    }

    @Test
    void transientFailureSchedulesRetryBeforeMaximumAttempts() {
        NotificationDelivery delivery = delivery();
        NotificationRequest request = request();
        NotificationRecipient recipient = recipient();
        stubPreparedDelivery(delivery, request, recipient);
        when(sender.send(any())).thenReturn(DeliveryResult.failure(
                "smtp", FailureCategory.TRANSIENT, "TIMEOUT", "try later", 60L));
        when(deliveryRepository.findByNotificationRequestIdOrderByCreatedAtAsc(1L))
                .thenReturn(List.of(delivery));

        worker.deliverDueNotifications();

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.RETRY_SCHEDULED);
        assertThat(delivery.getNextRetryAt()).isAfter(Instant.now().plusSeconds(55));
        assertThat(request.getStatus()).isEqualTo(RequestStatus.PROCESSING);
        verify(deadLetterRepository, never()).save(any());
    }

    @Test
    void exhaustedTransientFailureCreatesDeadLetter() {
        NotificationDelivery delivery = delivery();
        delivery.setAttemptCount(1);
        NotificationRequest request = request();
        NotificationRecipient recipient = recipient();
        stubPreparedDelivery(delivery, request, recipient);
        when(sender.send(any())).thenReturn(DeliveryResult.failure(
                "smtp", FailureCategory.RATE_LIMITED, "LIMIT", "too many", null));
        when(deadLetterRepository.findByNotificationDeliveryId(30L)).thenReturn(Optional.empty());
        when(deliveryRepository.findByNotificationRequestIdOrderByCreatedAtAsc(1L))
                .thenReturn(List.of(delivery));

        worker.deliverDueNotifications();

        assertThat(delivery.getStatus()).isEqualTo(DeliveryStatus.DEAD_LETTERED);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.FAILED);
        verify(deadLetterRepository).save(any());
    }

    private void stubPreparedDelivery(
            NotificationDelivery delivery, NotificationRequest request, NotificationRecipient recipient) {
        stubDue(delivery, request, recipient);
        TemplateDocument template = new TemplateDocument(
                "BOOKING_CONFIRMED", "Booking", null, Category.TRANSACTIONAL, Channel.EMAIL,
                "vi-VN", TemplateStatus.PUBLISHED, Map.of(), Map.of(), "Subject", "<p>Hello</p>",
                "Hello", "sha", "v1", Instant.now());
        when(templateRegistry.getPublishedTemplate("BOOKING_CONFIRMED", Channel.EMAIL, "vi-VN"))
                .thenReturn(template);
        when(payloadAdapter.adapt(any(), any())).thenReturn(Map.of());
        when(renderer.render(template, Map.of())).thenReturn(new RenderedTemplate("Subject", "<p>Hello</p>", "Hello"));
        when(senderResolver.resolve(Channel.EMAIL)).thenReturn(sender);
        when(cryptoService.decrypt("encrypted-email")).thenReturn("customer@example.com");
    }

    private void stubDue(
            NotificationDelivery delivery, NotificationRequest request, NotificationRecipient recipient) {
        when(deliveryRepository.findDue(any(), any(), any(Pageable.class))).thenReturn(List.of(delivery));
        when(requestRepository.findById(10L)).thenReturn(Optional.of(request));
        when(recipientRepository.findById(20L)).thenReturn(Optional.of(recipient));
    }

    private NotificationDelivery delivery() {
        NotificationDelivery delivery = new NotificationDelivery();
        ReflectionTestUtils.setField(delivery, "id", 30L);
        ReflectionTestUtils.setField(delivery, "publicId", "delivery-1");
        delivery.setNotificationRequestId(10L);
        delivery.setNotificationRecipientId(20L);
        delivery.setChannel(Channel.EMAIL);
        delivery.setProvider("smtp");
        delivery.setStatus(DeliveryStatus.PENDING);
        return delivery;
    }

    private NotificationRequest request() {
        NotificationRequest request = new NotificationRequest();
        ReflectionTestUtils.setField(request, "id", 1L);
        request.setPublicId("notification-1");
        request.setEventType("BOOKING_CONFIRMED");
        request.setCorrelationId("corr-1");
        request.setTemplateKey("BOOKING_CONFIRMED");
        request.setLocale("vi-VN");
        request.setCategory(Category.TRANSACTIONAL);
        request.setPayloadJson("{\"deepLink\":\"https://example.com/ticket\"}");
        request.setStatus(RequestStatus.ACCEPTED);
        return request;
    }

    private NotificationRecipient recipient() {
        NotificationRecipient recipient = new NotificationRecipient();
        ReflectionTestUtils.setField(recipient, "id", 20L);
        recipient.setUserPublicId("user-1");
        recipient.setEmailEncrypted("encrypted-email");
        return recipient;
    }
}
