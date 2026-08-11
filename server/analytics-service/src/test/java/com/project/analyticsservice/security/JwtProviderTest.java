package com.project.analyticsservice.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtProviderTest {

    private static final String SECRET =
            "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";
    private JwtProvider provider;

    @BeforeEach
    void setUp() {
        provider = new JwtProvider();
        ReflectionTestUtils.setField(provider, "jwtSecret", SECRET);
    }

    @Test
    void validatesAndReadsSignedClaims() {
        String token = token(Date.from(Instant.now().plusSeconds(60)));

        assertThat(provider.validateToken(token)).isTrue();
        assertThat(provider.getClaimsFromToken(token).getSubject()).isEqualTo("analytics-user");
    }

    @Test
    void validateTokenReturnsFalseForExpiredMalformedAndTamperedTokens() {
        String valid = token(Date.from(Instant.now().plusSeconds(60)));
        String tampered = valid.substring(0, valid.length() - 1)
                + (valid.endsWith("A") ? "B" : "A");

        assertThat(provider.validateToken(token(Date.from(Instant.now().minusSeconds(1))))).isFalse();
        assertThat(provider.validateToken("not-a-token")).isFalse();
        assertThat(provider.validateToken(tampered)).isFalse();
    }

    @Test
    void getClaimsPropagatesInvalidTokenFailure() {
        assertThatThrownBy(() -> provider.getClaimsFromToken("invalid"))
                .isInstanceOf(RuntimeException.class);
    }

    private String token(Date expiration) {
        return Jwts.builder()
                .setSubject("analytics-user")
                .setExpiration(expiration)
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET)))
                .compact();
    }
}
