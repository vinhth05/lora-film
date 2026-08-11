package com.project.notificationservice.controller;

import com.project.notificationservice.domain.NotificationTypes.Category;
import com.project.notificationservice.domain.NotificationTypes.Channel;
import com.project.notificationservice.domain.NotificationTypes.Priority;
import com.project.notificationservice.service.NotificationApplicationService;
import com.project.notificationservice.service.NotificationApplicationService.RequestDetails;
import com.project.notificationservice.service.NotificationCommands.AcceptedNotification;
import com.project.notificationservice.service.NotificationCommands.CreateNotificationCommand;
import com.project.notificationservice.service.NotificationCommands.RecipientCommand;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InternalNotificationControllerTest {

    @Mock
    private NotificationApplicationService service;

    @InjectMocks
    private InternalNotificationController controller;

    @Test
    void createUsesAcceptedForNewRequestAndOkForIdempotentRequest() {
        CreateNotificationCommand command = command("key-1");
        when(service.accept(command))
                .thenReturn(new AcceptedNotification("n-1", "ACCEPTED", false, 1))
                .thenReturn(new AcceptedNotification("n-1", "ACCEPTED", true, 1));

        assertThat(controller.create(command).getStatusCode()).isEqualTo(HttpStatus.ACCEPTED);
        assertThat(controller.create(command).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void batchAcceptsEveryCommand() {
        CreateNotificationCommand first = command("key-1");
        CreateNotificationCommand second = command("key-2");
        when(service.accept(first)).thenReturn(new AcceptedNotification("n-1", "ACCEPTED", false, 1));
        when(service.accept(second)).thenReturn(new AcceptedNotification("n-2", "ACCEPTED", false, 1));

        var response = controller.batch(List.of(first, second));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.ACCEPTED);
        assertThat(response.getBody().data()).extracting(AcceptedNotification::publicId)
                .containsExactly("n-1", "n-2");
    }

    @Test
    void queryAndCancelDelegateToApplicationService() {
        RequestDetails details = new RequestDetails(
                "n-1", "key", "booking", "event", "BOOKED", "corr", "TEMPLATE",
                null, null, "vi-VN", "TRANSACTIONAL", "NORMAL", "ACCEPTED", false,
                null, null, List.of());
        when(service.get("n-1")).thenReturn(details);
        when(service.cancel("n-1")).thenReturn(details);

        assertThat(controller.get("n-1").data()).isSameAs(details);
        assertThat(controller.deliveries("n-1").data()).isEmpty();
        assertThat(controller.cancel("n-1").data()).isSameAs(details);
        verify(service).cancel("n-1");
    }

    private CreateNotificationCommand command(String key) {
        return new CreateNotificationCommand(
                key, "booking-service", "event-1", "BOOKING_CONFIRMED", "corr-1", null,
                "BOOKING_CONFIRMED", "vi-VN", Category.TRANSACTIONAL, Priority.NORMAL,
                null, null, false, new RecipientCommand("u-1", "u@example.com", null, null),
                Set.of(Channel.EMAIL), Map.of("name", "Customer"));
    }
}
