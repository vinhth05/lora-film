package com.project.apigateway.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.SecretKey;
import java.time.Instant;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtUtilTest {

    private static final String SECRET =
            "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";

    private JwtUtil jwtUtil;
    private SecretKey signingKey;

    @BeforeEach
    void setUp() {
        jwtUtil = new JwtUtil();
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", SECRET);
        signingKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET));
    }

    @Test
    void getAllClaimsReturnsVerifiedPayload() {
        String token = Jwts.builder()
                .subject("member@example.com")
                .claim("userId", 42L)
                .issuedAt(Date.from(Instant.now().minusSeconds(5)))
                .expiration(Date.from(Instant.now().plusSeconds(60)))
                .signWith(signingKey)
                .compact();

        Claims claims = jwtUtil.getAllClaimsFromToken(token);

        assertThat(claims.getSubject()).isEqualTo("member@example.com");
        assertThat(claims.get("userId", Long.class)).isEqualTo(42L);
    }

    @Test
    void validateTokenAcceptsValidSignature() {
        String token = tokenExpiringAt(Instant.now().plusSeconds(60));

        assertThatCode(() -> jwtUtil.validateToken(token)).doesNotThrowAnyException();
    }

    @Test
    void validateTokenRejectsExpiredToken() {
        String token = tokenExpiringAt(Instant.now().minusSeconds(1));

        assertThatThrownBy(() -> jwtUtil.validateToken(token))
                .isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void validateTokenRejectsTamperedSignature() {
        String token = tokenExpiringAt(Instant.now().plusSeconds(60));
        char replacement = token.endsWith("A") ? 'B' : 'A';
        String tampered = token.substring(0, token.length() - 1) + replacement;

        assertThatThrownBy(() -> jwtUtil.validateToken(tampered))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void getAllClaimsRejectsMalformedToken() {
        assertThatThrownBy(() -> jwtUtil.getAllClaimsFromToken("not-a-jwt"))
                .isInstanceOf(JwtException.class);
    }

    private String tokenExpiringAt(Instant expiration) {
        return Jwts.builder()
                .subject("member@example.com")
                .expiration(Date.from(expiration))
                .signWith(signingKey)
                .compact();
    }
}
