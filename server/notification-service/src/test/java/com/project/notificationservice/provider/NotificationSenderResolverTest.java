package com.project.notificationservice.provider;

import com.project.notificationservice.domain.NotificationTypes.Channel;
import com.project.notificationservice.exception.NotificationException;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class NotificationSenderResolverTest {

    @Test
    void resolveReturnsSenderRegisteredForChannel() {
        NotificationChannelSender email = sender(Channel.EMAIL);
        NotificationChannelSender sms = sender(Channel.SMS);
        NotificationSenderResolver resolver = new NotificationSenderResolver(List.of(email, sms));

        assertThat(resolver.resolve(Channel.EMAIL)).isSameAs(email);
        assertThat(resolver.resolve(Channel.SMS)).isSameAs(sms);
    }

    @Test
    void duplicateChannelFailsFast() {
        assertThatThrownBy(() -> new NotificationSenderResolver(
                List.of(sender(Channel.EMAIL), sender(Channel.EMAIL))))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Duplicate sender");
    }

    @Test
    void missingChannelReportsServiceUnavailable() {
        NotificationSenderResolver resolver = new NotificationSenderResolver(List.of());

        assertThatThrownBy(() -> resolver.resolve(Channel.WEB_PUSH))
                .isInstanceOfSatisfying(NotificationException.class, exception -> {
                    assertThat(exception.getErrorCode()).isEqualTo("CHANNEL_NOT_CONFIGURED");
                    assertThat(exception.getStatus().value()).isEqualTo(503);
                });
    }

    private NotificationChannelSender sender(Channel channel) {
        NotificationChannelSender sender = mock(NotificationChannelSender.class);
        when(sender.supportedChannel()).thenReturn(channel);
        return sender;
    }
}
