package com.project.notificationservice.provider;

import com.project.notificationservice.domain.NotificationTypes.Channel;
import com.project.notificationservice.domain.NotificationTypes.FailureCategory;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class MockSmsNotificationSenderTest {

    private final MockSmsNotificationSender sender = new MockSmsNotificationSender();

    @Test
    void acceptsValidInternationalOrLocalPhone() {
        var result = sender.send(notification("+84901234567"));

        assertThat(sender.supportedChannel()).isEqualTo(Channel.SMS);
        assertThat(result.successful()).isTrue();
        assertThat(result.provider()).isEqualTo("mock-sms");
        assertThat(result.providerMessageId()).startsWith("sms-");
    }

    @Test
    void rejectsMissingOrMalformedPhone() {
        for (String destination : new String[] {null, "123", "+84 abc"}) {
            var result = sender.send(notification(destination));
            assertThat(result.successful()).isFalse();
            assertThat(result.failureCategory()).isEqualTo(FailureCategory.INVALID_RECIPIENT);
            assertThat(result.failureCode()).isEqualTo("INVALID_PHONE");
        }
    }

    private NotificationChannelSender.RenderedNotification notification(String destination) {
        return new NotificationChannelSender.RenderedNotification(
                "notification-1", "delivery-1", "user-1", destination,
                "subject", "<p>body</p>", "body", null, "SYSTEM", null, Map.of());
    }
}
