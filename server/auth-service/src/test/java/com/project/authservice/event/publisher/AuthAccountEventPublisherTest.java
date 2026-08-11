package com.project.authservice.event.publisher;

import com.project.authservice.client.CccdCheckClient;
import com.project.authservice.dto.request.RegisterRequest;
import com.project.authservice.entity.Account;
import com.project.authservice.entity.Role;
import com.project.authservice.event.dto.AccountVerifiedEvent;
import com.project.authservice.event.dto.RegistrationValidationRequestedEvent;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthAccountEventPublisherTest {

    @Mock private KafkaTemplate<String, Object> kafkaTemplate;
    private AuthAccountEventPublisher publisher;

    @BeforeEach
    void setUp() {
        publisher = new AuthAccountEventPublisher(kafkaTemplate);
        ReflectionTestUtils.setField(
                publisher, "registrationValidationRequestedTopic", "registration.validation");
        ReflectionTestUtils.setField(publisher, "accountVerifiedTopic", "account.verified");
    }

    @Test
    void publishRegistrationValidationRequestedBuildsVersionedEvent() {
        RegisterRequest request = request();
        when(kafkaTemplate.send(
                org.mockito.ArgumentMatchers.eq("registration.validation"),
                org.mockito.ArgumentMatchers.eq("request-1"),
                org.mockito.ArgumentMatchers.any()))
                .thenReturn(CompletableFuture.completedFuture(null));

        publisher.publishRegistrationValidationRequested(request, "request-1");

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(kafkaTemplate).send(
                org.mockito.ArgumentMatchers.eq("registration.validation"),
                org.mockito.ArgumentMatchers.eq("request-1"), captor.capture());
        RegistrationValidationRequestedEvent event =
                (RegistrationValidationRequestedEvent) captor.getValue();
        assertThat(event.getEventId()).isNotBlank();
        assertThat(event.getEventType()).isEqualTo("REGISTRATION_VALIDATION_REQUESTED");
        assertThat(event.getOccurredAt()).isNotNull();
        assertThat(event.getData().getRequestId()).isEqualTo("request-1");
        assertThat(event.getData().getEmail()).isEqualTo("member@example.com");
        assertThat(event.getData().getCccd()).isEqualTo("079123456789");
    }

    @Test
    void publishAccountVerifiedMapsIdentityDetailsAndBirthday() {
        Account account = account();
        CccdCheckClient.CccdInfo cccdInfo = new CccdCheckClient.CccdInfo(
                "079******789", "079", "Ho Chi Minh", "MALE", 2000, "valid");
        when(kafkaTemplate.send(
                org.mockito.ArgumentMatchers.eq("account.verified"),
                org.mockito.ArgumentMatchers.eq("42"),
                org.mockito.ArgumentMatchers.any()))
                .thenReturn(CompletableFuture.completedFuture(null));

        publisher.publishAccountVerified(account, request(), cccdInfo);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(kafkaTemplate).send(
                org.mockito.ArgumentMatchers.eq("account.verified"),
                org.mockito.ArgumentMatchers.eq("42"), captor.capture());
        AccountVerifiedEvent event = (AccountVerifiedEvent) captor.getValue();
        assertThat(event.getData().getAccountId()).isEqualTo(42L);
        assertThat(event.getData().getRole()).isEqualTo("CUSTOMER");
        assertThat(event.getData().getBirthday()).isEqualTo(java.time.LocalDate.of(2000, 1, 2));
        assertThat(event.getData().getCccdMasked()).isEqualTo("079******789");
        assertThat(event.getData().getProvinceName()).isEqualTo("Ho Chi Minh");
    }

    @Test
    void publishEmployeeAndOAuthProfileUseAccountVerifiedContract() {
        Account account = account();
        when(kafkaTemplate.send(
                org.mockito.ArgumentMatchers.eq("account.verified"),
                org.mockito.ArgumentMatchers.eq("42"),
                org.mockito.ArgumentMatchers.any()))
                .thenReturn(CompletableFuture.completedFuture(null));

        publisher.publishEmployeeAccountCreated(account, "Employee Name");
        publisher.publishOAuthAccountLinked(account, "OAuth Name", "https://avatar.example/a.png");

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(kafkaTemplate, org.mockito.Mockito.times(2))
                .send(org.mockito.ArgumentMatchers.eq("account.verified"),
                        org.mockito.ArgumentMatchers.eq("42"), captor.capture());
        AccountVerifiedEvent employee = (AccountVerifiedEvent) captor.getAllValues().get(0);
        AccountVerifiedEvent oauth = (AccountVerifiedEvent) captor.getAllValues().get(1);
        assertThat(employee.getData().getFullName()).isEqualTo("Employee Name");
        assertThat(oauth.getData().getFullName()).isEqualTo("OAuth Name");
        assertThat(oauth.getData().getAvatarUrl()).isEqualTo("https://avatar.example/a.png");
    }

    @Test
    void kafkaFailureIsPropagatedWithRequestContext() {
        CompletableFuture<Object> failed = new CompletableFuture<>();
        failed.completeExceptionally(new IllegalStateException("broker unavailable"));
        @SuppressWarnings({"rawtypes", "unchecked"})
        CompletableFuture raw = failed;
        when(kafkaTemplate.send(
                org.mockito.ArgumentMatchers.eq("registration.validation"),
                org.mockito.ArgumentMatchers.eq("request-fail"),
                org.mockito.ArgumentMatchers.any())).thenReturn(raw);

        assertThatThrownBy(() -> publisher.publishRegistrationValidationRequested(
                request(), "request-fail"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("requestId=request-fail");
    }

    private RegisterRequest request() {
        return new RegisterRequest(
                "Nguyen Van A", "member@example.com", "0901234567", "079123456789",
                "2000-01-02", "Password1!");
    }

    private Account account() {
        Role role = new Role();
        role.setRoleName("CUSTOMER");
        Account account = new Account();
        account.setId(42L);
        account.setEmail("member@example.com");
        account.setRole(role);
        return account;
    }
}
