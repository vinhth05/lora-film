package com.project.notificationservice.provider;

import com.project.notificationservice.domain.NotificationTypes.Channel;
import com.project.notificationservice.domain.NotificationTypes.FailureCategory;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class MockWebPushNotificationSenderTest {

    private final MockWebPushNotificationSender sender = new MockWebPushNotificationSender();

    @Test
    void acceptsSubscriptionPayload() {
        var result = sender.send(notification("{subscription}"));

        assertThat(sender.supportedChannel()).isEqualTo(Channel.WEB_PUSH);
        assertThat(result.successful()).isTrue();
        assertThat(result.providerMessageId()).startsWith("push-");
    }

    @Test
    void rejectsBlankSubscription() {
        var result = sender.send(notification(" "));

        assertThat(result.successful()).isFalse();
        assertThat(result.failureCategory()).isEqualTo(FailureCategory.INVALID_RECIPIENT);
        assertThat(result.failureCode()).isEqualTo("PUSH_SUBSCRIPTION_REQUIRED");
    }

    private NotificationChannelSender.RenderedNotification notification(String destination) {
        return new NotificationChannelSender.RenderedNotification(
                "notification-1", "delivery-1", "user-1", destination,
                "subject", "<p>body</p>", "body", null, "SYSTEM", null, Map.of());
    }
}
