package com.project.authservice.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.authservice.client.NotificationClient;
import com.project.authservice.dto.request.SendOtpRequest;
import com.project.authservice.dto.request.VerifyRequest;
import com.project.authservice.entity.Account;
import com.project.authservice.entity.RedisOtpData;
import com.project.authservice.enums.AccountStatus;
import com.project.authservice.exception.AccountAlreadyVerifiedException;
import com.project.authservice.exception.AccountNotFoundException;
import com.project.authservice.exception.InvalidOtpException;
import com.project.authservice.exception.OtpRateLimitException;
import com.project.authservice.repository.AccountRepository;
import com.project.authservice.service.impl.OtpVerificationServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OtpVerificationServiceImplTest {

    @Mock private AccountRepository accountRepository;
    @Mock private StringRedisTemplate redisTemplate;
    @Mock private ValueOperations<String, String> valueOperations;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private NotificationClient notificationClient;

    @Test
    void sendOtpNormalizesEmailPersistsHashedOtpAndUsesPendingRegistrationName() throws Exception {
        Account account = account(42L, AccountStatus.INACTIVE);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("otp:member@example.com")).thenReturn(null);
        when(valueOperations.get("pending_registration:member@example.com"))
                .thenReturn("{\"request\":{\"fullName\":\"Nguyen Van A\"}}");
        when(passwordEncoder.encode(anyString())).thenReturn("otp-hash");

        var result = service().sendOtp(new SendOtpRequest(" Member@Example.com "));

        assertThat(result.getAccountId()).isEqualTo(42L);
        assertThat(result.getExpiresIn()).isEqualTo(300L);
        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(valueOperations).set(eq("otp:member@example.com"), json.capture(), eq(Duration.ofMinutes(5)));
        RedisOtpData stored = new ObjectMapper().readValue(json.getValue(), RedisOtpData.class);
        assertThat(stored.getOtpHash()).isEqualTo("otp-hash");
        assertThat(stored.getFailedAttempts()).isZero();
        assertThat(stored.getCreatedAt()).isPositive();
        assertThat(stored.getLastSentAt()).isPositive();
        ArgumentCaptor<String> otp = ArgumentCaptor.forClass(String.class);
        verify(notificationClient).sendRegistrationOtp(
                eq(42L), eq("member@example.com"), eq("Nguyen Van A"), otp.capture());
        assertThat(otp.getValue()).matches("\\d{6}");
        verify(passwordEncoder).encode(otp.getValue());
    }

    @Test
    void sendOtpRejectsMissingOrAlreadyVerifiedAccount() {
        when(accountRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service().sendOtp(new SendOtpRequest("missing@example.com")))
                .isInstanceOf(AccountNotFoundException.class);

        when(accountRepository.findByEmail("active@example.com"))
                .thenReturn(Optional.of(account(1L, AccountStatus.ACTIVE)));
        assertThatThrownBy(() -> service().sendOtp(new SendOtpRequest("active@example.com")))
                .isInstanceOf(AccountAlreadyVerifiedException.class);
    }

    @Test
    void sendOtpEnforcesOneMinuteRateLimit() throws Exception {
        Account account = account(42L, AccountStatus.INACTIVE);
        RedisOtpData existing = new RedisOtpData(
                "hash", 0, System.currentTimeMillis() - 1_000, System.currentTimeMillis() - 1_000);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("otp:member@example.com"))
                .thenReturn(new ObjectMapper().writeValueAsString(existing));

        assertThatThrownBy(() -> service().sendOtp(new SendOtpRequest("member@example.com")))
                .isInstanceOf(OtpRateLimitException.class);
        verify(notificationClient, never()).sendRegistrationOtp(
                org.mockito.ArgumentMatchers.any(), anyString(), anyString(), anyString());
    }

    @Test
    void verifyDeletesOtpOnSuccess() throws Exception {
        Account account = account(42L, AccountStatus.INACTIVE);
        when(accountRepository.existsByEmail("member@example.com")).thenReturn(true);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("otp:member@example.com"))
                .thenReturn(otpJson("hash", 2));
        when(passwordEncoder.matches("123456", "hash")).thenReturn(true);

        service().verify(new VerifyRequest(" Member@Example.com ", "123456"));

        verify(redisTemplate).delete("otp:member@example.com");
    }

    @Test
    void verifyPreservesTtlWhenIncrementingFailedAttempts() throws Exception {
        Account account = account(42L, AccountStatus.INACTIVE);
        when(accountRepository.existsByEmail("member@example.com")).thenReturn(true);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("otp:member@example.com"))
                .thenReturn(otpJson("hash", 2));
        when(passwordEncoder.matches("000000", "hash")).thenReturn(false);
        when(redisTemplate.getExpire("otp:member@example.com")).thenReturn(120L);

        assertThatThrownBy(() -> service().verify(
                new VerifyRequest("member@example.com", "000000")))
                .isInstanceOf(InvalidOtpException.class);

        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(valueOperations).set(eq("otp:member@example.com"), json.capture(), eq(Duration.ofSeconds(120)));
        assertThat(new ObjectMapper().readValue(json.getValue(), RedisOtpData.class).getFailedAttempts())
                .isEqualTo(3);
    }

    @Test
    void verifyDeletesOtpAfterFifthFailure() throws Exception {
        Account account = account(42L, AccountStatus.INACTIVE);
        when(accountRepository.existsByEmail("member@example.com")).thenReturn(true);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("otp:member@example.com"))
                .thenReturn(otpJson("hash", 4));
        when(passwordEncoder.matches("000000", "hash")).thenReturn(false);

        assertThatThrownBy(() -> service().verify(
                new VerifyRequest("member@example.com", "000000")))
                .isInstanceOf(InvalidOtpException.class);

        verify(redisTemplate).delete("otp:member@example.com");
        verify(redisTemplate, never()).getExpire("otp:member@example.com");
    }

    @Test
    void verifyRejectsNullMissingVerifiedOrExpiredOtp() {
        assertThatThrownBy(() -> service().verify(new VerifyRequest(null, "123456")))
                .isInstanceOf(AccountNotFoundException.class);

        when(accountRepository.existsByEmail("missing@example.com")).thenReturn(false);
        assertThatThrownBy(() -> service().verify(new VerifyRequest("missing@example.com", "123456")))
                .isInstanceOf(AccountNotFoundException.class);

        when(accountRepository.existsByEmail("active@example.com")).thenReturn(true);
        when(accountRepository.findByEmail("active@example.com"))
                .thenReturn(Optional.of(account(1L, AccountStatus.ACTIVE)));
        assertThatThrownBy(() -> service().verify(new VerifyRequest("active@example.com", "123456")))
                .isInstanceOf(AccountAlreadyVerifiedException.class);
    }

    @Test
    void notificationDelegatesCoverForgotPasswordAndChangeEmail() {
        OtpVerificationServiceImpl service = service();

        service.sendForgotPasswordEmail(1L, "old@example.com", "123456");
        service.sendChangeEmailOtp(1L, "old@example.com", "new@example.com", "654321");

        verify(notificationClient).sendForgotPasswordOtp(1L, "old@example.com", "123456");
        verify(notificationClient).sendChangeEmailOtp(
                1L, "old@example.com", "new@example.com", "654321");
    }

    private OtpVerificationServiceImpl service() {
        return new OtpVerificationServiceImpl(
                accountRepository, redisTemplate, passwordEncoder, notificationClient);
    }

    private Account account(Long id, AccountStatus status) {
        Account value = new Account();
        value.setId(id);
        value.setStatus(status);
        return value;
    }

    private String otpJson(String hash, int failedAttempts) throws Exception {
        return new ObjectMapper().writeValueAsString(
                new RedisOtpData(hash, failedAttempts, System.currentTimeMillis(), 0));
    }
}
