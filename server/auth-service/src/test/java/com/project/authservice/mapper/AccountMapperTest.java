package com.project.authservice.mapper;

import com.project.authservice.entity.Account;
import com.project.authservice.entity.Role;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AccountMapperTest {

    private final AccountMapper mapper = new AccountMapper();

    @Test
    void toRegisterResponseMapsIdentityEmailAndRole() {
        Role role = new Role();
        role.setRoleName("CUSTOMER");
        Account account = new Account();
        account.setId(42L);
        account.setEmail("member@example.com");
        account.setRole(role);

        var result = mapper.toRegisterResponse(account);

        assertThat(result.getAccountId()).isEqualTo(42L);
        assertThat(result.getEmail()).isEqualTo("member@example.com");
        assertThat(result.getRole()).isEqualTo("CUSTOMER");
    }

    @Test
    void toRegisterResponseAllowsAccountWithoutLegacyRole() {
        Account account = new Account();
        account.setId(43L);
        account.setEmail("pending@example.com");

        assertThat(mapper.toRegisterResponse(account).getRole()).isNull();
    }
}
