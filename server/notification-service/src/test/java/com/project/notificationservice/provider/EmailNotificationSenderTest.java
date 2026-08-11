package com.project.notificationservice.provider;

import com.project.notificationservice.domain.NotificationTypes.Channel;
import com.project.notificationservice.domain.NotificationTypes.FailureCategory;
import com.project.notificationservice.provider.NotificationChannelSender.RenderedNotification;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.Map;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailNotificationSenderTest {

    @Mock
    private JavaMailSender mailSender;

    private EmailNotificationSender sender;
    private MimeMessage message;

    @BeforeEach
    void setUp() {
        sender = new EmailNotificationSender(mailSender, "notifications@example.com", "LoraFilm");
        message = new MimeMessage(Session.getInstance(new Properties()));
    }

    @Test
    void exposesEmailChannelAndRejectsInvalidAddress() {
        assertThat(sender.supportedChannel()).isEqualTo(Channel.EMAIL);

        var result = sender.send(notification("not-an-email"));

        assertThat(result.successful()).isFalse();
        assertThat(result.failureCategory()).isEqualTo(FailureCategory.INVALID_RECIPIENT);
        assertThat(result.failureCode()).isEqualTo("INVALID_EMAIL");
        verify(mailSender, never()).send(any(MimeMessage.class));
    }

    @Test
    void buildsAndSendsMimeMessage() throws Exception {
        when(mailSender.createMimeMessage()).thenReturn(message);

        var result = sender.send(notification("customer@example.com"));

        assertThat(result.successful()).isTrue();
        assertThat(result.provider()).isEqualTo("smtp");
        assertThat(message.getSubject()).isEqualTo("Subject");
        assertThat(message.getHeader("X-LoraFilm-Notification-Id", null)).isEqualTo("notification-1");
        verify(mailSender).send(message);
    }

    @Test
    void classifiesMailProviderFailures() {
        when(mailSender.createMimeMessage()).thenReturn(message);
        org.mockito.Mockito.doThrow(new MailAuthenticationException("bad credentials"))
                .when(mailSender).send(message);
        assertThat(sender.send(notification("customer@example.com")).failureCategory())
                .isEqualTo(FailureCategory.AUTHENTICATION_ERROR);

        org.mockito.Mockito.reset(mailSender);
        when(mailSender.createMimeMessage()).thenReturn(message);
        org.mockito.Mockito.doThrow(new MailSendException("unavailable"))
                .when(mailSender).send(message);
        assertThat(sender.send(notification("customer@example.com")).failureCategory())
                .isEqualTo(FailureCategory.TRANSIENT);
    }

    @Test
    void classifiesUnexpectedPreparationFailureAsProviderRejected() {
        when(mailSender.createMimeMessage()).thenThrow(new IllegalStateException("broken"));

        var result = sender.send(notification("customer@example.com"));

        assertThat(result.failureCategory()).isEqualTo(FailureCategory.PROVIDER_REJECTED);
        assertThat(result.failureCode()).isEqualTo("SMTP_REJECTED");
    }

    private RenderedNotification notification(String destination) {
        return new RenderedNotification(
                "notification-1", "delivery-1", "user-1", destination, "Subject",
                "<html><body>Hello</body></html>", "Hello", null, "TRANSACTIONAL", null,
                Map.of());
    }
}
