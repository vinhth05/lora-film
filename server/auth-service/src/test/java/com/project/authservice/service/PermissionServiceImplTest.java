package com.project.authservice.service;

import com.project.authservice.dto.PermissionDto;
import com.project.authservice.entity.Permission;
import com.project.authservice.exception.DuplicateResourceException;
import com.project.authservice.exception.ResourceNotFoundException;
import com.project.authservice.repository.PermissionRepository;
import com.project.authservice.service.impl.PermissionServiceImpl;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PermissionServiceImplTest {

    @Mock private PermissionRepository repository;
    @Mock private AuditLogService auditLogService;
    @Mock private HttpServletRequest request;

    @Test
    void getAllAndGetByIdMapEntitiesToDtos() {
        Permission permission = permission(1L, "USER_READ", "Read users", "USER", "description");
        when(repository.findAll()).thenReturn(List.of(permission));
        when(repository.findById(1L)).thenReturn(Optional.of(permission));

        assertThat(service().getAllPermissions()).singleElement().satisfies(dto -> {
            assertThat(dto.getCode()).isEqualTo("USER_READ");
            assertThat(dto.getModule()).isEqualTo("USER");
        });
        assertThat(service().getPermissionById(1L).getName()).isEqualTo("Read users");
    }

    @Test
    void getByIdReportsMissingPermission() {
        when(repository.findById(404L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service().getPermissionById(404L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void createNormalizesCodeDerivesModuleAndTrimsValues() {
        PermissionDto input = PermissionDto.builder()
                .code(" user_write ")
                .name(" Write users ")
                .module(" ")
                .description("  update user records  ")
                .build();
        when(repository.existsByCode("USER_WRITE")).thenReturn(false);
        when(repository.save(org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
            Permission value = invocation.getArgument(0);
            value.setId(2L);
            return value;
        });

        PermissionDto result = service().createPermission(input);

        assertThat(result.getCode()).isEqualTo("USER_WRITE");
        assertThat(result.getName()).isEqualTo("Write users");
        assertThat(result.getModule()).isEqualTo("USER");
        assertThat(result.getDescription()).isEqualTo("update user records");
        verify(auditLogService).log(null, "CREATE_PERMISSION", request);
    }

    @Test
    void createRejectsDuplicateNormalizedCode() {
        PermissionDto input = PermissionDto.builder()
                .code(" user_read ").name("Read").module("USER").build();
        when(repository.existsByCode("USER_READ")).thenReturn(true);

        assertThatThrownBy(() -> service().createPermission(input))
                .isInstanceOf(DuplicateResourceException.class)
                .hasMessageContaining("USER_READ");
    }

    @Test
    void updatePreservesCodeAndUsesGeneralFallbackForUnscopedCode() {
        Permission permission = permission(3L, "ROOT", "Old", "OLD", "old");
        when(repository.findById(3L)).thenReturn(Optional.of(permission));
        when(repository.save(permission)).thenReturn(permission);
        PermissionDto input = PermissionDto.builder()
                .name(" Root access ").module(null).description(" ").build();

        PermissionDto result = service().updatePermission(3L, input);

        assertThat(result.getCode()).isEqualTo("ROOT");
        assertThat(result.getModule()).isEqualTo("GENERAL");
        assertThat(result.getDescription()).isNull();
        verify(auditLogService).log(null, "UPDATE_PERMISSION", request);
    }

    @Test
    void deleteLoadsEntityAuditsAndDeletesIt() {
        Permission permission = permission(4L, "USER_DELETE", "Delete", "USER", null);
        when(repository.findById(4L)).thenReturn(Optional.of(permission));

        service().deletePermission(4L);

        verify(repository).delete(permission);
        verify(auditLogService).log(null, "DELETE_PERMISSION", request);
    }

    private PermissionServiceImpl service() {
        return new PermissionServiceImpl(repository, auditLogService, request);
    }

    private Permission permission(Long id, String code, String name, String module, String description) {
        Permission value = Permission.builder()
                .id(id).code(code).name(name).module(module).description(description).build();
        return value;
    }
}
