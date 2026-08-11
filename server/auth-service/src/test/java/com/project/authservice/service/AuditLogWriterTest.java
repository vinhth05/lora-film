package com.project.authservice.service;

import com.project.authservice.entity.Account;
import com.project.authservice.entity.AuditLog;
import com.project.authservice.repository.AccountRepository;
import com.project.authservice.repository.AuditLogRepository;
import com.project.authservice.service.impl.AuditLogWriter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuditLogWriterTest {

    @Mock private AuditLogRepository auditLogRepository;
    @Mock private AccountRepository accountRepository;

    @Test
    void writeAssociatesExistingAccountAndRequestMetadata() {
        Account account = new Account();
        account.setId(42L);
        when(accountRepository.findById(42L)).thenReturn(Optional.of(account));

        new AuditLogWriter(auditLogRepository, accountRepository)
                .write(42L, "LOGIN", "/api/auth/login", "127.0.0.1", "JUnit");

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).saveAndFlush(captor.capture());
        assertThat(captor.getValue().getAccount()).isSameAs(account);
        assertThat(captor.getValue().getAction()).isEqualTo("LOGIN");
        assertThat(captor.getValue().getResource()).isEqualTo("/api/auth/login");
        assertThat(captor.getValue().getIpAddress()).isEqualTo("127.0.0.1");
        assertThat(captor.getValue().getUserAgent()).isEqualTo("JUnit");
    }

    @Test
    void writeAllowsSystemEventWithoutAccountLookup() {
        new AuditLogWriter(auditLogRepository, accountRepository)
                .write(null, "BOOTSTRAP", "SYSTEM", null, null);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).saveAndFlush(captor.capture());
        assertThat(captor.getValue().getAccount()).isNull();
        verify(accountRepository, never()).findById(org.mockito.ArgumentMatchers.anyLong());
    }
}
