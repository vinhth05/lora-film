package com.project.authservice.config;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;

import com.project.authservice.entity.Account;
import com.project.authservice.entity.Permission;
import com.project.authservice.entity.Role;
import com.project.authservice.enums.AccountStatus;
import com.project.authservice.repository.AccountRepository;
import com.project.authservice.repository.PermissionRepository;
import com.project.authservice.repository.RoleRepository;
import com.project.authservice.security.SystemPermissionCatalog;

import static com.project.authservice.util.SensitiveDataMasker.maskEmail;

@Configuration
@ConditionalOnProperty(prefix = "app.bootstrap", name = "enabled", havingValue = "true")
public class SystemBootstrap {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(SystemBootstrap.class);

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final AccountRepository accountRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.bootstrap.admin-email:}")
    private String adminEmail;

    @Value("${app.bootstrap.admin-password:}")
    private String adminPassword;

    public SystemBootstrap(
            RoleRepository roleRepository,
            PermissionRepository permissionRepository,
            AccountRepository accountRepository,
            PasswordEncoder passwordEncoder) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.accountRepository = accountRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Bean
    public CommandLineRunner initializeSystemData() {
        return args -> {
            log.info("Starting System Data Bootstrap...");
            initializePermissions();
            initializeRoles();
            initializeAdminAccount();
            log.info("System Data Bootstrap Completed Successfully.");
        };
    }

    @Transactional
    protected void initializePermissions() {
        for (SystemPermissionCatalog.Definition definition : SystemPermissionCatalog.definitions()) {
            permissionRepository.findByCode(definition.code()).ifPresentOrElse(
                permission -> {
                    permission.setName(definition.name());
                    permission.setModule(definition.module());
                    permission.setDescription(definition.description());
                    permissionRepository.save(permission);
                },
                () -> {
                    Permission p = Permission.builder()
                        .code(definition.code())
                        .name(definition.name())
                        .module(definition.module())
                        .description(definition.description())
                        .build();
                    permissionRepository.save(p);
                    log.info("Created new permission: {}", definition.code());
                }
            );
        }
    }

    @Transactional
    protected void initializeRoles() {
        List<Permission> allPermissions = permissionRepository.findAll();
        
        Set<Permission> customerPermissions = allPermissions.stream()
            .filter(p -> Set.of(
                "AUTH_LOGIN", "AUTH_LOGOUT", "AUTH_REFRESH_TOKEN", 
                "AUTH_VIEW_PROFILE", "AUTH_UPDATE_PROFILE", "AUTH_CHANGE_PASSWORD"
            ).contains(p.getCode()))
            .collect(Collectors.toSet());

        synchronizeSystemRole("ADMIN", "Administrator", new HashSet<>(allPermissions));
        synchronizeSystemRole("EMPLOYEE", "Employee", new HashSet<>());
        synchronizeSystemRole("CUSTOMER", "Customer", customerPermissions);
        grantPermissionsIfRoleExists("ACCOUNTANT", allPermissions.stream()
                .filter(permission -> "PERM_VIEW_FINANCE".equals(permission.getCode()))
                .collect(Collectors.toSet()));
    }

    private void synchronizeSystemRole(String code, String name, Set<Permission> permissions) {
        roleRepository.findByCode(code).ifPresentOrElse(
            role -> {
                role.setPermissions(new HashSet<>(permissions));
                roleRepository.save(role);
                log.debug("Synchronized protected role {}.", code);
            },
            () -> {
                Role r = Role.builder()
                    .code(code)
                    .roleName(code)
                    .description(name)
                    .permissions(permissions)
                    .build();
                roleRepository.save(r);
                log.info("Created new role: {}", code);
            }
        );
    }

    private void grantPermissionsIfRoleExists(String code, Set<Permission> permissions) {
        roleRepository.findByCode(code).ifPresent(role -> {
            Set<Permission> updated = new HashSet<>(role.getPermissions());
            if (updated.addAll(permissions)) {
                role.setPermissions(updated);
                roleRepository.save(role);
                log.info("Granted deployed permissions to protected role {}.", code);
            }
        });
    }

    @Transactional
    protected void initializeAdminAccount() {
        if (adminEmail == null || adminEmail.isBlank() || adminPassword == null || adminPassword.isBlank()) {
            log.warn("Bootstrap admin credentials are not configured; default admin creation was skipped");
            return;
        }
        adminEmail = adminEmail.trim().toLowerCase(java.util.Locale.ROOT);
        if (accountRepository.existsByEmail(adminEmail)) {
            log.debug("Admin account {} already exists.", maskEmail(adminEmail));
            return;
        }

        Role adminRole = roleRepository.findByCode("ADMIN")
            .orElseThrow(() -> new RuntimeException("ADMIN role not found"));

        Account admin = Account.builder()
            .email(adminEmail)
            .passwordHash(passwordEncoder.encode(adminPassword))
            .status(AccountStatus.ACTIVE)
            .isEnabled(true)
            .isDeleted(false)
            .roles(new HashSet<>(Set.of(adminRole)))
            .build();

        accountRepository.save(admin);
        log.info("Created default admin account: {}", maskEmail(adminEmail));
    }
}
