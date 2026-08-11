package com.project.notificationservice.service;

import com.project.notificationservice.exception.NotificationException;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RecipientCryptoServiceTest {

    private static final String KEY = Base64.getEncoder().encodeToString(
            "0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8));

    @Test
    void encryptAndDecryptRoundTripUtf8WithRandomIv() {
        RecipientCryptoService service = new RecipientCryptoService(KEY);

        String first = service.encrypt("member+vé@example.com");
        String second = service.encrypt("member+vé@example.com");

        assertThat(first).isNotEqualTo(second);
        assertThat(service.decrypt(first)).isEqualTo("member+vé@example.com");
        assertThat(service.decrypt(second)).isEqualTo("member+vé@example.com");
    }

    @Test
    void blankValuesRemainNullWithoutRequiringAKey() {
        RecipientCryptoService service = new RecipientCryptoService("");

        assertThat(service.encrypt(null)).isNull();
        assertThat(service.encrypt(" ")).isNull();
        assertThat(service.decrypt(null)).isNull();
        assertThat(service.decrypt(" ")).isNull();
    }

    @Test
    void missingKeyReportsServiceUnavailableForRealData() {
        RecipientCryptoService service = new RecipientCryptoService("");

        assertThatThrownBy(() -> service.encrypt("member@example.com"))
                .isInstanceOfSatisfying(NotificationException.class, exception -> {
                    assertThat(exception.getErrorCode()).isEqualTo("RECIPIENT_KEY_NOT_CONFIGURED");
                    assertThat(exception.getStatus().value()).isEqualTo(503);
                });
    }

    @Test
    void invalidKeyConfigurationFailsFast() {
        assertThatThrownBy(() -> new RecipientCryptoService("not-base64"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Base64-encoded 32-byte key");
        assertThatThrownBy(() -> new RecipientCryptoService(
                Base64.getEncoder().encodeToString("too-short".getBytes(StandardCharsets.UTF_8))))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void tamperedCiphertextReportsDecryptionFailure() {
        RecipientCryptoService service = new RecipientCryptoService(KEY);
        String encrypted = service.encrypt("member@example.com");
        byte[] bytes = Base64.getDecoder().decode(encrypted);
        bytes[bytes.length - 1] ^= 1;
        String tampered = Base64.getEncoder().encodeToString(bytes);

        assertThatThrownBy(() -> service.decrypt(tampered))
                .isInstanceOfSatisfying(NotificationException.class,
                        exception -> assertThat(exception.getErrorCode())
                                .isEqualTo("RECIPIENT_DECRYPTION_FAILED"));
    }
}
