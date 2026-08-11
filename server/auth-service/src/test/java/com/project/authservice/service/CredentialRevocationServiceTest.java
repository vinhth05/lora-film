package com.project.authservice.service;

import com.project.authservice.entity.RefreshToken;
import com.project.authservice.entity.UserSession;
import com.project.authservice.repository.RefreshTokenRepository;
import com.project.authservice.repository.UserSessionRepository;
import com.project.authservice.util.JwtUtil;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CredentialRevocationServiceTest {

    @Mock private UserSessionRepository sessionRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private StringRedisTemplate redisTemplate;
    @Mock private ValueOperations<String, String> valueOperations;
    @Mock private JwtUtil jwtUtil;

    @Test
    void revokeMarksSessionAndRefreshTokenAndCreatesSessionTombstone() {
        RefreshToken token = new RefreshToken();
        token.setIsRevoked(false);
        UserSession session = new UserSession();
        session.setId(9L);
        session.setRefreshToken(token);
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(jwtUtil.getJwtExpirationMs()).thenReturn(900_000);

        service().revoke(session);

        assertThat(token.getIsRevoked()).isTrue();
        assertThat(token.getRevokedAt()).isNotNull();
        assertThat(session.getIsActive()).isFalse();
        assertThat(session.getLogoutAt()).isNotNull();
        verify(valueOperations).set("revoked_session:9", "revoked", Duration.ofMillis(900_000));
        verify(refreshTokenRepository).save(token);
        verify(sessionRepository).save(session);
    }

    @Test
    void revokeWithoutPersistedIdOrRefreshTokenOnlyClosesSession() {
        UserSession session = new UserSession();

        service().revoke(session);

        verify(redisTemplate, never()).opsForValue();
        verify(refreshTokenRepository, never()).save(org.mockito.ArgumentMatchers.any());
        assertThat(session.getIsActive()).isFalse();
        verify(sessionRepository).save(session);
    }

    @Test
    void revokeAllRevokesActiveTokensAndSetsAccountCutoff() {
        RefreshToken first = new RefreshToken();
        first.setIsRevoked(false);
        RefreshToken second = new RefreshToken();
        second.setIsRevoked(false);
        when(sessionRepository.findByAccountIdAndIsOnlineTrue(42L)).thenReturn(List.of());
        when(refreshTokenRepository.findActiveTokensByAccountId(42L))
                .thenReturn(List.of(first, second));
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(jwtUtil.getJwtExpirationMs()).thenReturn(60_000);

        service().revokeAll(42L);

        assertThat(first.getIsRevoked()).isTrue();
        assertThat(second.getIsRevoked()).isTrue();
        assertThat(first.getRevokedAt()).isNotNull();
        verify(refreshTokenRepository).saveAll(List.of(first, second));
        verify(valueOperations).set(
                eq("account_revoked_after:42"),
                org.mockito.ArgumentMatchers.matches("\\d+"),
                eq(Duration.ofMillis(60_000)));
    }

    private CredentialRevocationService service() {
        return new CredentialRevocationService(
                sessionRepository, refreshTokenRepository, redisTemplate, jwtUtil);
    }
}
