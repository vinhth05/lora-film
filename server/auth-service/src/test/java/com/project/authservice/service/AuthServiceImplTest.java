package com.project.authservice.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.authservice.client.CccdCheckClient;
import com.project.authservice.dto.request.ChangePasswordRequest;
import com.project.authservice.dto.request.ForgotPasswordRequest;
import com.project.authservice.dto.request.LoginRequest;
import com.project.authservice.entity.Account;
import com.project.authservice.entity.PasswordResetToken;
import com.project.authservice.entity.RefreshToken;
import com.project.authservice.entity.Role;
import com.project.authservice.entity.UserSession;
import com.project.authservice.enums.AccountStatus;
import com.project.authservice.event.publisher.AuthAccountEventPublisher;
import com.project.authservice.exception.AccountInactiveException;
import com.project.authservice.exception.AccountNotVerifiedException;
import com.project.authservice.exception.BusinessException;
import com.project.authservice.exception.InvalidCredentialsException;
import com.project.authservice.exception.LoginRateLimitException;
import com.project.authservice.exception.ResourceNotFoundException;
import com.project.authservice.repository.AccountRepository;
import com.project.authservice.repository.LoginHistoryRepository;
import com.project.authservice.repository.PasswordResetTokenRepository;
import com.project.authservice.repository.RefreshTokenRepository;
import com.project.authservice.repository.RoleRepository;
import com.project.authservice.repository.UserSessionRepository;
import com.project.authservice.service.impl.AuthServiceImpl;
import com.project.authservice.util.JwtUtil;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Date;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceImplTest {

    @Mock private AccountRepository accountRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtUtil jwtUtil;
    @Mock private CccdCheckClient cccdCheckClient;
    @Mock private VerificationService verificationService;
    @Mock private AuditLogService auditLogService;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private HttpServletRequest servletRequest;
    @Mock private AuthAccountEventPublisher eventPublisher;
    @Mock private StringRedisTemplate redisTemplate;
    @Mock private ValueOperations<String, String> valueOperations;
    @Mock private UserSessionRepository userSessionRepository;
    @Mock private LoginHistoryRepository loginHistoryRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private CredentialRevocationService credentialRevocationService;
    @Mock private AuthOutboxService authOutboxService;

    @Test
    void loginEnforcesRateLimitBeforeAccountLookup() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn("5");

        assertThatThrownBy(() -> service().login(
                new LoginRequest(" Member@Example.com ", "Password1!")))
                .isInstanceOf(LoginRateLimitException.class);
        verify(accountRepository, never()).findByEmail(anyString());
    }

    @Test
    void loginUnknownEmailRecordsAttemptAndAudit() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(null);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.empty());
        when(valueOperations.increment(anyString())).thenReturn(1L);

        assertThatThrownBy(() -> service().login(
                new LoginRequest(" Member@Example.com ", "wrong")))
                .isInstanceOf(InvalidCredentialsException.class);

        verify(redisTemplate).expire(anyString(), eq(Duration.ofMinutes(30)));
        verify(auditLogService).log(null, "LOGIN_FAILED_INVALID_PASSWORD", servletRequest);
    }

    @Test
    void loginRejectsWrongPasswordUnverifiedAndDisabledAccounts() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(null);
        Account account = account(AccountStatus.ACTIVE);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(passwordEncoder.matches("wrong", "encoded")).thenReturn(false);
        when(valueOperations.increment(anyString())).thenReturn(2L);
        assertThatThrownBy(() -> service().login(new LoginRequest("member@example.com", "wrong")))
                .isInstanceOf(InvalidCredentialsException.class);

        account.setStatus(AccountStatus.INACTIVE);
        when(passwordEncoder.matches("correct", "encoded")).thenReturn(true);
        assertThatThrownBy(() -> service().login(new LoginRequest("member@example.com", "correct")))
                .isInstanceOf(AccountNotVerifiedException.class);

        account.setStatus(AccountStatus.ACTIVE);
        account.setIsEnabled(false);
        assertThatThrownBy(() -> service().login(new LoginRequest("member@example.com", "correct")))
                .isInstanceOf(AccountInactiveException.class);
    }

    @Test
    void loginSuccessRotatesSameDeviceAndIssuesPersistedSessionTokens() {
        Account account = account(AccountStatus.ACTIVE);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(null);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(passwordEncoder.matches("Password1!", "encoded")).thenReturn(true);
        when(servletRequest.getHeader("User-Agent"))
                .thenReturn("Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Mobile");
        when(servletRequest.getRemoteAddr()).thenReturn("127.0.0.1");
        UserSession previous = new UserSession();
        when(userSessionRepository.findByAccountIdAndIsOnlineTrueAndUserAgent(
                eq(42L), anyString())).thenReturn(List.of(previous));
        when(refreshTokenRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(userSessionRepository.save(any())).thenAnswer(invocation -> {
            UserSession session = invocation.getArgument(0);
            session.setId(9L);
            return session;
        });
        when(jwtUtil.generateToken(
                eq(42L), eq("member@example.com"), eq("CUSTOMER"),
                anySet(), eq(9L), eq(true), anySet())).thenReturn("access-token");
        when(jwtUtil.getJwtExpirationMs()).thenReturn(900_000);

        var result = service().login(
                new LoginRequest(" Member@Example.com ", "Password1!", true));

        assertThat(result.getAccessToken()).isEqualTo("access-token");
        assertThat(result.getRefreshToken()).contains(".");
        assertThat(result.getExpiresIn()).isEqualTo(900L);
        assertThat(result.getRole()).isEqualTo("CUSTOMER");
        verify(credentialRevocationService).revoke(previous);
        verify(redisTemplate).delete(anyString());
        verify(accountRepository).save(account);
        verify(loginHistoryRepository).save(any());
        verify(auditLogService).log(42L, "LOGIN_SUCCESS", servletRequest);
        ArgumentCaptor<UserSession> session = ArgumentCaptor.forClass(UserSession.class);
        verify(userSessionRepository).save(session.capture());
        assertThat(session.getValue().getDeviceType()).isEqualTo("MOBILE");
        assertThat(session.getValue().getBrowser()).isEqualTo("Chrome");
        assertThat(session.getValue().getOperatingSystem()).isEqualTo("Windows");
        assertThat(session.getValue().getExpiredAt()).isAfter(LocalDateTime.now().plusDays(29));
    }

    @Test
    void logoutBlacklistsAccessTokenAndRevokesMatchingSession() {
        Account account = account(AccountStatus.ACTIVE);
        UserSession session = new UserSession();
        when(jwtUtil.extractUsername("access-token")).thenReturn("member@example.com");
        when(jwtUtil.extractExpiration("access-token"))
                .thenReturn(new Date(System.currentTimeMillis() + 60_000));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(jwtUtil.extractSessionId("access-token")).thenReturn(9L);
        when(userSessionRepository.findByIdAndAccountId(9L, 42L)).thenReturn(Optional.of(session));

        service().logout("access-token");

        verify(valueOperations).set(
                org.mockito.ArgumentMatchers.startsWith("blacklist:"),
                eq("revoked"), any(Duration.class));
        verify(credentialRevocationService).revoke(session);
        verify(auditLogService).log(42L, "LOGOUT_SUCCESS", servletRequest);
    }

    @Test
    void logoutAllRequiresAccountAndRevokesAllCredentials() {
        when(accountRepository.findByEmail("member@example.com"))
                .thenReturn(Optional.of(account(AccountStatus.ACTIVE)));

        service().logoutAll("member@example.com");

        verify(credentialRevocationService).revokeAll(42L);
        verify(auditLogService).log(42L, "LOGOUT_ALL_SUCCESS", servletRequest);

        when(accountRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service().logoutAll("missing@example.com"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void forgotPasswordSilentlyIgnoresUnknownButCreatesOtpForActiveAccount() {
        when(accountRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());
        service().forgotPassword(new ForgotPasswordRequest("missing@example.com"));
        verify(passwordResetTokenRepository, never()).save(any());

        Account account = account(AccountStatus.ACTIVE);
        PasswordResetToken previous = PasswordResetToken.builder().isUsed(false).build();
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(passwordResetTokenRepository.findByAccountIdAndIsUsedFalse(42L))
                .thenReturn(List.of(previous));

        service().forgotPassword(new ForgotPasswordRequest(" Member@Example.com "));

        assertThat(previous.getIsUsed()).isTrue();
        assertThat(previous.getUsedAt()).isNotNull();
        ArgumentCaptor<PasswordResetToken> token = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(passwordResetTokenRepository).save(token.capture());
        assertThat(token.getValue().getOtpCode()).matches("\\d{6}");
        assertThat(token.getValue().getExpiredAt()).isAfter(LocalDateTime.now().plusMinutes(14));
        verify(verificationService).sendForgotPasswordEmail(
                42L, "member@example.com", token.getValue().getOtpCode());
    }

    @Test
    void changePasswordValidatesOldAndNewThenRevokesCredentials() {
        Account account = account(AccountStatus.ACTIVE);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(passwordEncoder.matches("old", "encoded")).thenReturn(true);
        when(passwordEncoder.matches("NewPassword1!", "encoded")).thenReturn(false);
        when(passwordEncoder.encode("NewPassword1!")).thenReturn("new-encoded");

        service().changePassword(
                new ChangePasswordRequest("old", "NewPassword1!"), "member@example.com");

        assertThat(account.getPasswordHash()).isEqualTo("new-encoded");
        verify(accountRepository).save(account);
        verify(credentialRevocationService).revokeAll(42L);
        verify(authOutboxService).record(eq("ACCOUNT_PASSWORD_CHANGED"), eq(42L), any());
        verify(auditLogService).log(42L, "PASSWORD_CHANGED", servletRequest);
    }

    @Test
    void changePasswordRejectsWrongOldOrReusedCurrentPassword() {
        Account account = account(AccountStatus.ACTIVE);
        when(accountRepository.findByEmail("member@example.com")).thenReturn(Optional.of(account));
        when(passwordEncoder.matches("wrong", "encoded")).thenReturn(false);
        assertThatThrownBy(() -> service().changePassword(
                new ChangePasswordRequest("wrong", "NewPassword1!"), "member@example.com"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Old password");

        when(passwordEncoder.matches("old", "encoded")).thenReturn(true);
        when(passwordEncoder.matches("encoded-again", "encoded")).thenReturn(true);
        assertThatThrownBy(() -> service().changePassword(
                new ChangePasswordRequest("old", "encoded-again"), "member@example.com"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("different");
    }

    private AuthServiceImpl service() {
        return new AuthServiceImpl(
                accountRepository, roleRepository, passwordEncoder, jwtUtil, cccdCheckClient,
                verificationService, auditLogService, refreshTokenRepository, servletRequest,
                eventPublisher, redisTemplate, new ObjectMapper(), userSessionRepository,
                loginHistoryRepository, passwordResetTokenRepository,
                credentialRevocationService, authOutboxService);
    }

    private Account account(AccountStatus status) {
        Role role = new Role();
        role.setCode("CUSTOMER");
        role.setRoleName("CUSTOMER");
        Account account = new Account();
        account.setId(42L);
        account.setEmail("member@example.com");
        account.setPasswordHash("encoded");
        account.setStatus(status);
        account.setIsEnabled(true);
        account.setIsDeleted(false);
        account.setRole(role);
        return account;
    }
}
