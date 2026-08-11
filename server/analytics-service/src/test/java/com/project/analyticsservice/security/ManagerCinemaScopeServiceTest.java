package com.project.analyticsservice.security;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ManagerCinemaScopeServiceTest {

    private final ManagerCinemaScopeService service = new ManagerCinemaScopeService();

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void assignedCinemaKeysNormalizesStringsAndDropsInvalidValues() {
        TestingAuthenticationToken authentication = manager();
        authentication.setDetails(Map.of(
                "cinemaPublicIds", List.of(" Cinema-A ", "CINEMA-A", "", 42, "cinema-b")));
        SecurityContextHolder.getContext().setAuthentication(authentication);

        assertThat(service.isManager()).isTrue();
        assertThat(service.assignedCinemaKeys()).containsExactly("cinema-a", "cinema-b");
    }

    @Test
    void assignedCinemaKeysRequiresAuthenticatedPrincipal() {
        TestingAuthenticationToken authentication = manager();
        authentication.setAuthenticated(false);
        SecurityContextHolder.getContext().setAuthentication(authentication);

        assertThatThrownBy(service::assignedCinemaKeys).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void assignedCinemaKeysReturnsEmptyWhenClaimIsMissing() {
        TestingAuthenticationToken authentication = manager();
        authentication.setDetails(Map.of("unrelated", List.of("cinema-a")));
        SecurityContextHolder.getContext().setAuthentication(authentication);

        assertThat(service.assignedCinemaKeys()).isEmpty();
    }

    @Test
    void requireIfManagerAllowsAssignedCinemaAndRejectsOthers() {
        TestingAuthenticationToken authentication = manager();
        authentication.setDetails(Map.of("cinemaPublicIds", List.of("cinema-a")));
        SecurityContextHolder.getContext().setAuthentication(authentication);

        assertThatCode(() -> service.requireIfManager(" CINEMA-A ")).doesNotThrowAnyException();
        assertThatThrownBy(() -> service.requireIfManager("cinema-b"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.requireIfManager(null))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void requireIfManagerDoesNotRestrictNonManager() {
        TestingAuthenticationToken authentication = new TestingAuthenticationToken(
                "admin", "n/a", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(authentication);

        assertThatCode(() -> service.requireIfManager(null)).doesNotThrowAnyException();
    }

    private TestingAuthenticationToken manager() {
        return new TestingAuthenticationToken(
                "manager", "n/a", List.of(new SimpleGrantedAuthority("ROLE_MANAGER")));
    }
}
