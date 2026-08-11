package com.project.analyticsservice.domain.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PayloadHashServiceTest {

    private final PayloadHashService service = new PayloadHashService();

    @Test
    void sha256ReturnsLowercaseCanonicalDigest() {
        assertThat(service.sha256("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    @Test
    void sha256UsesUtf8AndIsDeterministic() {
        String first = service.sha256("LoraFilm - phim Việt");

        assertThat(first).hasSize(64);
        assertThat(service.sha256("LoraFilm - phim Việt")).isEqualTo(first);
        assertThat(service.sha256("LoraFilm - phim Viet")).isNotEqualTo(first);
    }
}
