package com.project.authservice.config;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import static org.assertj.core.api.Assertions.assertThat;

class AuditorAwareImplTest {

    private final AuditorAwareImpl auditorAware = new AuditorAwareImpl();

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void returnsLongAndNumericCredentials() {
        authenticate("user", 17L);
        assertThat(auditorAware.getCurrentAuditor()).contains(17L);

        authenticate("user", Integer.valueOf(18));
        assertThat(auditorAware.getCurrentAuditor()).contains(18L);
    }

    @Test
    void fallsBackToNumericAuthenticationName() {
        authenticate("19", "credentials");

        assertThat(auditorAware.getCurrentAuditor()).contains(19L);
    }

    @Test
    void returnsEmptyForMissingAnonymousUnauthenticatedOrNonNumericPrincipal() {
        assertThat(auditorAware.getCurrentAuditor()).isEmpty();

        TestingAuthenticationToken anonymous = new TestingAuthenticationToken(
                "anonymousUser", "credentials");
        anonymous.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(anonymous);
        assertThat(auditorAware.getCurrentAuditor()).isEmpty();

        TestingAuthenticationToken unauthenticated = new TestingAuthenticationToken("20", "credentials");
        unauthenticated.setAuthenticated(false);
        SecurityContextHolder.getContext().setAuthentication(unauthenticated);
        assertThat(auditorAware.getCurrentAuditor()).isEmpty();

        authenticate("not-a-number", "credentials");
        assertThat(auditorAware.getCurrentAuditor()).isEmpty();
    }

    private void authenticate(Object principal, Object credentials) {
        TestingAuthenticationToken authentication =
                new TestingAuthenticationToken(principal, credentials, "ROLE_USER");
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }
}
