package com.project.authservice.util;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RefreshTokenHashUtilTest {

    @Test
    void hashReturnsCanonicalSha256Hex() {
        assertThat(RefreshTokenHashUtil.hash("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    @Test
    void hashUsesUtf8AndDoesNotExposeInput() {
        String hash = RefreshTokenHashUtil.hash("refresh-token-tiếng-Việt");

        assertThat(hash).hasSize(64).doesNotContain("refresh-token");
        assertThat(RefreshTokenHashUtil.hash("refresh-token-tiếng-Việt")).isEqualTo(hash);
        assertThat(RefreshTokenHashUtil.hash("refresh-token-tieng-Viet")).isNotEqualTo(hash);
    }
}
