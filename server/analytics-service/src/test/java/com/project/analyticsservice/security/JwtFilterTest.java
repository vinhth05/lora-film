package com.project.analyticsservice.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtFilterTest {

    @Mock private JwtProvider jwtProvider;
    @Mock private FilterChain chain;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void validBearerTokenCreatesAuthenticationWithNormalizedAuthorities() throws Exception {
        Claims claims = Jwts.claims().setSubject("manager@example.com");
        claims.putAll(Map.of(
                "role", "MANAGER",
                "roles", List.of("ROLE_MANAGER", "ROLE_AUDITOR", ""),
                "permissions", List.of("ANALYTICS_READ", "ROLE_AUDITOR"),
                "cinemaPublicIds", List.of("cinema-a")));
        when(jwtProvider.validateToken("valid-token")).thenReturn(true);
        when(jwtProvider.getClaimsFromToken("valid-token")).thenReturn(claims);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/analytics");
        request.addHeader("Authorization", "Bearer valid-token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        new JwtFilter(jwtProvider).doFilter(request, response, chain);

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication.getName()).isEqualTo("manager@example.com");
        assertThat(authentication.getAuthorities()).extracting("authority")
                .containsExactly("ROLE_MANAGER", "ROLE_AUDITOR", "ANALYTICS_READ");
        assertThat(authentication.getDetails()).isSameAs(claims);
        verify(chain).doFilter(request, response);
    }

    @Test
    void missingRoleUsesRoleUserFallback() throws Exception {
        Claims claims = Jwts.claims().setSubject("user@example.com");
        when(jwtProvider.validateToken("valid-token")).thenReturn(true);
        when(jwtProvider.getClaimsFromToken("valid-token")).thenReturn(claims);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/analytics");
        request.addHeader("Authorization", "Bearer valid-token");

        new JwtFilter(jwtProvider).doFilter(request, new MockHttpServletResponse(), chain);

        assertThat(SecurityContextHolder.getContext().getAuthentication().getAuthorities())
                .extracting("authority").containsExactly("ROLE_USER");
    }

    @Test
    void providerFailureIsSwallowedAndRequestContinuesUnauthenticated() throws Exception {
        when(jwtProvider.validateToken("bad-token")).thenThrow(new IllegalArgumentException("bad"));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/analytics");
        request.addHeader("Authorization", "Bearer bad-token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        new JwtFilter(jwtProvider).doFilter(request, response, chain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(chain).doFilter(request, response);
    }

    @Test
    void swaggerRequestSkipsJwtProcessing() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/swagger-ui/index.html");
        request.setServletPath("/swagger-ui/index.html");
        MockHttpServletResponse response = new MockHttpServletResponse();

        new JwtFilter(jwtProvider).doFilter(request, response, chain);

        verify(jwtProvider, never()).validateToken(org.mockito.ArgumentMatchers.anyString());
        verify(chain).doFilter(request, response);
    }
}
