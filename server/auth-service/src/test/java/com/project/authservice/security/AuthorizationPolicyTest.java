package com.project.authservice.security;

import com.project.authservice.entity.Permission;
import com.project.authservice.entity.Role;
import com.project.authservice.exception.BusinessException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AuthorizationPolicyTest {

    private final AuthorizationPolicy policy = new AuthorizationPolicy();

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void magicPermissionDoesNotBecomeAdministrator() {
        authenticate(42L, "ROLE_CUSTOM_OPERATOR", "PERM_ROOT_ACCESS");

        assertThat(policy.isAdministrator()).isFalse();
        assertThat(policy.canDelegate("PERM_ROOT_ACCESS")).isFalse();
        assertThat(policy.canAssign(role("ADMIN", Set.of()))).isFalse();
    }

    @Test
    void permissionRowsCannotImpersonateSpringRoleAuthorities() {
        authenticate(1L, "ROLE_ADMIN");

        assertThatThrownBy(() -> policy.assertCanCreateRole(Set.of(permission("ROLE_ADMIN"))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cannot impersonate");
    }

    @Test
    void delegatedAdministratorCannotGrantAuthoritiesTheyDoNotHold() {
        authenticate(42L, "ROLE_CUSTOM_IAM", "ROLE_CREATE", "CUSTOMER_VIEW");

        assertThatThrownBy(() -> policy.assertCanCreateRole(Set.of(permission("PAYROLL_APPROVE"))))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("PAYROLL_APPROVE");
    }

    @Test
    void delegatedAdministratorCanGrantOwnAuthority() {
        authenticate(42L, "ROLE_CUSTOM_IAM", "ROLE_CREATE", "CUSTOMER_VIEW");

        policy.assertCanCreateRole(Set.of(permission("CUSTOMER_VIEW")));
    }

    @Test
    void customRolesCannotImpersonateCodeRecognizedRoles() {
        authenticate(1L, "ROLE_ADMIN");

        assertThatThrownBy(() -> policy.assertCustomRoleCode("MANAGER"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("CUSTOM_");
        policy.assertCustomRoleCode("CUSTOM_CINEMA_MANAGER");
    }

    @Test
    void systemPermissionMetadataIsImmutable() {
        authenticate(1L, "ROLE_ADMIN");

        assertThatThrownBy(() -> policy.assertPermissionMutable(permission("ACCOUNT_ROLE_ASSIGN")))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("code-owned");
        policy.assertPermissionMutable(permission("CUSTOM_EXPORT_REPORT"));
    }

    @Test
    void accountIdComesFromAuthenticatedCredential() {
        authenticate(77L, "ROLE_ADMIN");

        assertThat(policy.currentAccountId()).isEqualTo(77L);
    }

    private void authenticate(Long accountId, String... authorities) {
        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                "operator@example.com",
                accountId,
                List.of(authorities).stream().map(SimpleGrantedAuthority::new).toList());
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    private Permission permission(String code) {
        return Permission.builder().code(code).name(code).module("TEST").build();
    }

    private Role role(String code, Set<Permission> permissions) {
        return Role.builder().code(code).roleName(code).permissions(permissions).build();
    }
}
