package com.project.authservice.config;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import com.project.authservice.entity.Role;
import com.project.authservice.repository.RoleRepository;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DefaultRoleInitializer implements ApplicationRunner {
    private static final org.slf4j.Logger log =
            org.slf4j.LoggerFactory.getLogger(DefaultRoleInitializer.class);

    private final RoleRepository roleRepository;
    private final List<String> defaultRoles;

    public DefaultRoleInitializer(
            RoleRepository roleRepository,
            @Value("${app.security.default-roles:ADMIN,CUSTOMER,EMPLOYEE}") List<String> defaultRoles) {
        this.roleRepository = roleRepository;
        this.defaultRoles = defaultRoles;
    }

    @Override
    public void run(ApplicationArguments args) {
        defaultRoles.stream()
                .map(this::normalize)
                .filter(code -> !code.isBlank())
                .distinct()
                .forEach(this::createIfMissing);
    }

    private void createIfMissing(String code) {
        if (roleRepository.findByCode(code).isPresent()) {
            log.debug("Default role {} already exists.", code);
            return;
        }

        Role role = Role.builder()
                .code(code)
                .roleName(code)
                .description(descriptionFor(code))
                .permissions(new HashSet<>())
                .build();
        roleRepository.save(role);
        log.info("Created default role: {}", code);
    }

    private String normalize(String roleName) {
        return roleName == null ? "" : roleName.trim().toUpperCase(Locale.ROOT);
    }

    private String descriptionFor(String code) {
        return switch (code) {
            case "ADMIN" -> "Administrator";
            case "CUSTOMER" -> "Customer";
            case "EMPLOYEE" -> "Employee";
            default -> code;
        };
    }
}
