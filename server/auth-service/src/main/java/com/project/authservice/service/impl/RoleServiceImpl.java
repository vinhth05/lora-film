package com.project.authservice.service.impl;

import com.project.authservice.dto.PermissionDto;
import com.project.authservice.dto.RoleDto;
import com.project.authservice.dto.RoleOptionDto;
import com.project.authservice.entity.Permission;
import com.project.authservice.entity.Role;
import com.project.authservice.exception.DuplicateResourceException;
import com.project.authservice.exception.ResourceNotFoundException;
import com.project.authservice.repository.PermissionRepository;
import com.project.authservice.repository.RoleRepository;
import com.project.authservice.repository.AccountRepository;
import com.project.authservice.service.CredentialRevocationService;
import com.project.authservice.service.AuthOutboxService;
import com.project.authservice.service.RoleService;
import com.project.authservice.security.AuthorizationPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RoleServiceImpl implements RoleService {

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final com.project.authservice.service.AuditLogService auditLogService;
    private final jakarta.servlet.http.HttpServletRequest request;
    private final AccountRepository accountRepository;
    private final CredentialRevocationService credentialRevocationService;
    private final AuthOutboxService authOutboxService;
    private final AuthorizationPolicy authorizationPolicy;

    @Override
    @Transactional(readOnly = true)
    public List<RoleDto> getAllRoles() {
        return roleRepository.findAll().stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<RoleOptionDto> getRoleOptions() {
        return roleRepository.findAll().stream()
                .map(role -> new RoleOptionDto(
                        role.getId(),
                        role.getCode(),
                        role.getRoleName(),
                        authorizationPolicy.isProtectedRole(role.getCode()),
                        authorizationPolicy.canAssign(role)))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public RoleDto getRoleById(Long id) {
        Role role = roleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found"));
        return mapToDto(role);
    }

    @Override
    @Transactional
    public RoleDto createRole(RoleDto request) {
        String name = request.getName().trim();
        String code = normalizeCode(request.getCode() == null || request.getCode().isBlank()
                ? name
                : request.getCode());
        authorizationPolicy.assertCustomRoleCode(code);
        if (roleRepository.existsByCode(code)) {
            throw new DuplicateResourceException("Role code already exists: " + code);
        }
        if (roleRepository.existsByRoleNameIgnoreCase(name)) {
            throw new DuplicateResourceException("Role name already exists: " + name);
        }

        Role role = Role.builder()
                .code(code)
                .roleName(name)
                .description(trimToNull(request.getDescription()))
                .build();

        Set<Permission> requestedPermissions = resolvePermissions(request);
        authorizationPolicy.assertCanCreateRole(requestedPermissions);
        role.setPermissions(requestedPermissions);
        
        role = roleRepository.save(role);
        auditLogService.log(null, "CREATE_ROLE", this.request);
        return mapToDto(role);
    }

    @Override
    @Transactional
    public RoleDto updateRole(Long id, RoleDto request) {
        Role role = roleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found"));
        authorizationPolicy.assertRoleMutable(role);
                
        String name = request.getName().trim();
        roleRepository.findByRoleNameIgnoreCase(name)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DuplicateResourceException("Role name already exists: " + name);
                });
        role.setRoleName(name);
        role.setDescription(trimToNull(request.getDescription()));

        if (request.getPermissionIds() != null || request.getPermissions() != null) {
            Set<Permission> requestedPermissions = resolvePermissions(request);
            authorizationPolicy.assertCanChangeRolePermissions(role.getPermissions(), requestedPermissions);
            role.setPermissions(requestedPermissions);
        }
        
        role = roleRepository.save(role);
        Role updatedRole = role;
        accountRepository.findAllByRolesId(updatedRole.getId()).forEach(account -> {
            credentialRevocationService.revokeAll(account.getId());
            authOutboxService.record("ACCOUNT_PERMISSIONS_CHANGED", account.getId(),
                    java.util.Map.of("accountId", account.getId(), "role", updatedRole.getCode()));
        });
        auditLogService.log(null, "UPDATE_ROLE", this.request);
        return mapToDto(role);
    }

    @Override
    @Transactional
    public void deleteRole(Long id) {
        Role role = roleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found"));
        authorizationPolicy.assertCanDeleteRole(role);
        if (accountRepository.existsByRolesId(role.getId())) {
            throw new com.project.authservice.exception.BusinessException(
                    "Role is assigned to one or more accounts and cannot be deleted");
        }
        roleRepository.delete(role);
        auditLogService.log(null, "DELETE_ROLE", this.request);
    }

    private RoleDto mapToDto(Role role) {
        Set<PermissionDto> permissions = role.getPermissions().stream()
                .map(p -> PermissionDto.builder()
                        .id(p.getId())
                        .code(p.getCode())
                        .name(p.getName())
                        .module(p.getModule())
                        .description(p.getDescription())
                        .systemPermission(authorizationPolicy.isSystemPermission(p.getCode()))
                        .delegable(authorizationPolicy.canDelegate(p.getCode()))
                        .riskLevel(authorizationPolicy.riskLevel(p.getCode()))
                        .build())
                .collect(Collectors.toSet());
                
        return RoleDto.builder()
                .id(role.getId())
                .code(role.getCode())
                .name(role.getRoleName())
                .description(role.getDescription())
                .permissionIds(permissions.stream().map(PermissionDto::getId).collect(Collectors.toSet()))
                .permissions(permissions)
                .systemRole(authorizationPolicy.isProtectedRole(role.getCode()))
                .build();
    }

    private Set<Permission> resolvePermissions(RoleDto request) {
        Set<Long> ids = new HashSet<>();
        if (request.getPermissionIds() != null) {
            ids.addAll(request.getPermissionIds());
        }
        if (request.getPermissions() != null) {
            request.getPermissions().stream()
                    .map(PermissionDto::getId)
                    .filter(java.util.Objects::nonNull)
                    .forEach(ids::add);
        }
        Set<Permission> permissions = new HashSet<>(permissionRepository.findAllById(ids));
        if (permissions.size() != ids.size()) {
            throw new ResourceNotFoundException("One or more permissions were not found");
        }
        return permissions;
    }

    private String normalizeCode(String value) {
        return value.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_");
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
    public RoleServiceImpl(RoleRepository roleRepository, PermissionRepository permissionRepository,
                           com.project.authservice.service.AuditLogService auditLogService,
                           jakarta.servlet.http.HttpServletRequest request,
                           AccountRepository accountRepository,
                           CredentialRevocationService credentialRevocationService,
                           AuthOutboxService authOutboxService,
                           AuthorizationPolicy authorizationPolicy) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.auditLogService = auditLogService;
        this.request = request;
        this.accountRepository = accountRepository;
        this.credentialRevocationService = credentialRevocationService;
        this.authOutboxService = authOutboxService;
        this.authorizationPolicy = authorizationPolicy;
    }
}
