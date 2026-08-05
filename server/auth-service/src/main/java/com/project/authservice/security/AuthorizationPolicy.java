package com.project.authservice.security;

import com.project.authservice.entity.Permission;
import com.project.authservice.entity.Role;
import com.project.authservice.exception.BusinessException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Central guardrails for delegated RBAC administration.
 *
 * <p>Endpoint annotations decide who may enter the administration use case;
 * this policy prevents an authorized operator from escalating beyond their own
 * authority once inside it.</p>
 */
@Component
public class AuthorizationPolicy {

    private static final Set<String> PROTECTED_ROLE_CODES = Set.of(
            "ADMIN", "SUPER_ADMIN", "CUSTOMER", "EMPLOYEE", "STAFF", "SUPERVISOR",
            "MANAGER", "ACCOUNTANT", "FINANCE", "FINANCE_DIRECTOR", "CSKH",
            "MARKETING_MANAGER", "MARKETING_STAFF", "LEGAL_COMPLIANCE",
            "OPERATIONS_MANAGER", "CONFIGURATION_MANAGER"
    );

    public boolean isAdministrator() {
        return authorities().contains("ROLE_ADMIN");
    }

    public boolean isProtectedRole(String roleCode) {
        return roleCode != null && PROTECTED_ROLE_CODES.contains(normalize(roleCode));
    }

    public boolean isSystemPermission(String permissionCode) {
        return SystemPermissionCatalog.isSystemPermission(normalize(permissionCode));
    }

    public boolean canDelegate(String permissionCode) {
        String normalized = normalize(permissionCode);
        return !isReservedAuthorityCode(normalized)
                && (isAdministrator() || authorities().contains(normalized));
    }

    public boolean canAssign(Role role) {
        if (role == null) {
            return false;
        }
        Set<String> permissionCodes = permissionCodes(role);
        if (permissionCodes.stream().anyMatch(this::isReservedAuthorityCode)) {
            return false;
        }
        if (isAdministrator()) {
            return true;
        }
        return !isProtectedRole(role.getCode()) && permissionCodes.stream().allMatch(this::canDelegate);
    }

    public void assertCustomRoleCode(String roleCode) {
        String normalized = normalize(roleCode);
        if (!normalized.startsWith("CUSTOM_") || isProtectedRole(normalized)) {
            throw new BusinessException(
                    "Custom role codes must start with CUSTOM_ and must not impersonate a protected system role");
        }
    }

    public void assertRoleMutable(Role role) {
        if (role != null && isProtectedRole(role.getCode())) {
            throw new BusinessException("Protected system roles cannot be modified or deleted");
        }
    }

    public void assertCanCreateRole(Set<Permission> requestedPermissions) {
        assertCanDelegate(permissionCodes(requestedPermissions));
    }

    public void assertCanChangeRolePermissions(Set<Permission> existingPermissions,
                                               Set<Permission> requestedPermissions) {
        Set<String> changed = permissionCodes(existingPermissions);
        Set<String> requested = permissionCodes(requestedPermissions);
        changed.removeAll(requested);

        Set<String> additions = permissionCodes(requestedPermissions);
        additions.removeAll(permissionCodes(existingPermissions));
        changed.addAll(additions);
        assertCanDelegate(changed);
    }

    public void assertCanDeleteRole(Role role) {
        assertRoleMutable(role);
        assertCanDelegate(permissionCodes(role));
    }

    public void assertCanAssign(Role role) {
        if (!canAssign(role)) {
            throw new BusinessException("You cannot assign a role containing authorities you do not hold");
        }
    }

    public void assertCustomPermissionCode(String permissionCode) {
        String normalized = normalize(permissionCode);
        if (!normalized.startsWith("CUSTOM_") || SystemPermissionCatalog.isSystemPermission(normalized)) {
            throw new BusinessException("Runtime permission codes must use the CUSTOM_ namespace");
        }
    }

    public void assertPermissionMutable(Permission permission) {
        if (permission != null && isSystemPermission(permission.getCode())) {
            throw new BusinessException("System permissions are code-owned and cannot be changed at runtime");
        }
    }

    public Long currentAccountId() {
        Authentication authentication = authentication();
        if (authentication == null) {
            return null;
        }
        Object credentials = authentication.getCredentials();
        return credentials instanceof Number number ? number.longValue() : null;
    }

    public String riskLevel(String permissionCode) {
        return SystemPermissionCatalog.riskLevel(normalize(permissionCode)).name();
    }

    private void assertCanDelegate(Set<String> permissionCodes) {
        Set<String> reserved = permissionCodes.stream()
                .filter(this::isReservedAuthorityCode)
                .collect(Collectors.toCollection(java.util.TreeSet::new));
        if (!reserved.isEmpty()) {
            throw new BusinessException(
                    "Permission entries cannot impersonate role authorities: " + String.join(", ", reserved));
        }
        if (isAdministrator()) {
            return;
        }
        Set<String> denied = permissionCodes.stream()
                .filter(code -> !canDelegate(code))
                .collect(Collectors.toCollection(java.util.TreeSet::new));
        if (!denied.isEmpty()) {
            throw new BusinessException("Cannot delegate permissions you do not hold: " + String.join(", ", denied));
        }
    }

    private Set<String> permissionCodes(Role role) {
        return role == null ? new HashSet<>() : permissionCodes(role.getPermissions());
    }

    private Set<String> permissionCodes(Set<Permission> permissions) {
        if (permissions == null) {
            return new HashSet<>();
        }
        return permissions.stream()
                .map(Permission::getCode)
                .filter(java.util.Objects::nonNull)
                .map(this::normalize)
                .collect(Collectors.toCollection(HashSet::new));
    }

    private Set<String> authorities() {
        Authentication authentication = authentication();
        if (authentication == null || authentication.getAuthorities() == null) {
            return Set.of();
        }
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(java.util.Objects::nonNull)
                .map(this::normalize)
                .collect(Collectors.toUnmodifiableSet());
    }

    private Authentication authentication() {
        return SecurityContextHolder.getContext().getAuthentication();
    }

    private boolean isReservedAuthorityCode(String code) {
        return code.startsWith("ROLE_") || "PERM_ROOT_ACCESS".equals(code);
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }
}
