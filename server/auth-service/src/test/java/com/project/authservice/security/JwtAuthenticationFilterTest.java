package com.project.authservice.security;

import com.project.authservice.util.JwtUtil;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtAuthenticationFilterTest {

    @Mock private JwtUtil jwtUtil;
    @Mock private StringRedisTemplate redisTemplate;
    @Mock private ValueOperations<String, String> valueOperations;
    @Mock private FilterChain chain;

    @BeforeEach
    void setUpRedis() {
        org.mockito.Mockito.lenient().when(redisTemplate.opsForValue()).thenReturn(valueOperations);
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void validTokenCreatesTrustedAuthenticationAndRootAdminAuthority() throws Exception {
        stubToken("token", 42L, 9L);
        when(jwtUtil.extractUsername("token")).thenReturn("manager@example.com");
        when(jwtUtil.extractRole("token")).thenReturn("MANAGER");
        when(jwtUtil.extractPermissions("token"))
                .thenReturn(Set.of("PERM_ROOT_ACCESS", "ANALYTICS_READ"));
        when(redisTemplate.hasKey(anyString())).thenReturn(false);
        when(valueOperations.get("account_revoked_after:42")).thenReturn(null);
        MockHttpServletRequest request = request("token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter().doFilter(request, response, chain);

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication.getName()).isEqualTo("manager@example.com");
        assertThat(authentication.getCredentials()).isEqualTo(42L);
        assertThat(authentication.getAuthorities()).extracting("authority")
                .containsExactlyInAnyOrder(
                        "ROLE_MANAGER", "PERM_ROOT_ACCESS", "ANALYTICS_READ", "ROLE_ADMIN");
        verify(chain).doFilter(request, response);
    }

    @Test
    void blacklistedTokenReturnsUnauthorizedWithoutContinuing() throws Exception {
        stubToken("revoked", 42L, 9L);
        when(redisTemplate.hasKey(org.mockito.ArgumentMatchers.startsWith("blacklist:")))
                .thenReturn(true);
        MockHttpServletRequest request = request("revoked");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter().doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(401);
        verify(chain, never()).doFilter(request, response);
    }

    @Test
    void accountRevocationBoundaryRejectsOlderToken() throws Exception {
        stubToken("old", 42L, null);
        when(redisTemplate.hasKey(anyString())).thenReturn(false);
        when(valueOperations.get("account_revoked_after:42")).thenReturn("2000");
        when(jwtUtil.extractIssuedAtMillis("old")).thenReturn(1_999L);
        MockHttpServletRequest request = request("old");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter().doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(401);
        verify(chain, never()).doFilter(request, response);
    }

    @Test
    void invalidTokenOrProviderFailureContinuesUnauthenticated() throws Exception {
        when(jwtUtil.validateToken("bad")).thenThrow(new IllegalArgumentException("bad"));
        MockHttpServletRequest request = request("bad");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter().doFilter(request, response, chain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(chain).doFilter(request, response);
    }

    @Test
    void requestWithoutBearerHeaderBypassesJwtUtilities() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/auth/me");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter().doFilter(request, response, chain);

        verify(jwtUtil, never()).validateToken(anyString());
        verify(chain).doFilter(request, response);
    }

    private void stubToken(String token, Long accountId, Long sessionId) {
        when(jwtUtil.validateToken(token)).thenReturn(true);
        when(jwtUtil.extractUserId(token)).thenReturn(accountId);
        when(jwtUtil.extractSessionId(token)).thenReturn(sessionId);
    }

    private MockHttpServletRequest request(String token) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/auth/me");
        request.addHeader("Authorization", "Bearer " + token);
        return request;
    }

    private JwtAuthenticationFilter filter() {
        return new JwtAuthenticationFilter(jwtUtil, redisTemplate);
    }
}
