package com.project.authservice.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.project.authservice.entity.Role;
import com.project.authservice.repository.RoleRepository;

@ExtendWith(MockitoExtension.class)
class DefaultRoleInitializerTest {

    @Mock
    private RoleRepository roleRepository;

    private DefaultRoleInitializer initializer;

    @BeforeEach
    void setUp() {
        initializer = new DefaultRoleInitializer(
                roleRepository,
                List.of("ADMIN", "CUSTOMER", "EMPLOYEE"));
    }

    @Test
    void createsTheThreeDefaultRolesWhenTheyAreMissing() {
        when(roleRepository.findByCode("ADMIN")).thenReturn(Optional.empty());
        when(roleRepository.findByCode("CUSTOMER")).thenReturn(Optional.empty());
        when(roleRepository.findByCode("EMPLOYEE")).thenReturn(Optional.empty());

        initializer.run(null);

        ArgumentCaptor<Role> captor = ArgumentCaptor.forClass(Role.class);
        verify(roleRepository, times(3)).save(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(Role::getCode)
                .containsExactly("ADMIN", "CUSTOMER", "EMPLOYEE");
        assertThat(captor.getAllValues())
                .allSatisfy(role -> {
                    assertThat(role.getRoleName()).isEqualTo(role.getCode());
                    assertThat(role.getPermissions()).isEmpty();
                });
    }

    @Test
    void doesNotCreateRolesThatAlreadyExist() {
        Role admin = Role.builder().code("ADMIN").roleName("ADMIN").build();
        when(roleRepository.findByCode("ADMIN")).thenReturn(Optional.of(admin));
        when(roleRepository.findByCode("CUSTOMER")).thenReturn(Optional.empty());
        when(roleRepository.findByCode("EMPLOYEE")).thenReturn(Optional.empty());

        initializer.run(null);

        ArgumentCaptor<Role> captor = ArgumentCaptor.forClass(Role.class);
        verify(roleRepository, times(2)).save(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(Role::getCode)
                .containsExactly("CUSTOMER", "EMPLOYEE");
    }
}
