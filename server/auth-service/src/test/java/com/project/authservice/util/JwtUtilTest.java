package com.project.authservice.util;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.SecretKey;
import java.time.Instant;
import java.util.Date;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class JwtUtilTest {

    private static final String SECRET =
            "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";
    private JwtUtil jwtUtil;
    private SecretKey key;

    @BeforeEach
    void setUp() {
        jwtUtil = new JwtUtil();
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", SECRET);
        ReflectionTestUtils.setField(jwtUtil, "jwtExpirationMs", 900_000);
        key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET));
    }

    @Test
    void fullAccessTokenRoundTripsAllTrustedClaims() {
        String token = jwtUtil.generateToken(
                42L, "member@example.com", "MANAGER",
                Set.of("ANALYTICS_READ", "CINEMA_MANAGE"), 9L, true,
                Set.of("cinema-a", "cinema-b"));

        assertThat(jwtUtil.validateToken(token)).isTrue();
        assertThat(jwtUtil.extractUsername(token)).isEqualTo("member@example.com");
        assertThat(jwtUtil.extractUserId(token)).isEqualTo(42L);
        assertThat(jwtUtil.extractRole(token)).isEqualTo("MANAGER");
        assertThat(jwtUtil.extractSessionId(token)).isEqualTo(9L);
        assertThat(jwtUtil.extractTokenType(token)).isEqualTo("access");
        assertThat(jwtUtil.extractPermissions(token))
                .containsExactlyInAnyOrder("ANALYTICS_READ", "CINEMA_MANAGE");
        assertThat(jwtUtil.extractCinemaPublicIds(token))
                .containsExactlyInAnyOrder("cinema-a", "cinema-b");
        assertThat(jwtUtil.extractIssuedAt(token)).isNotNull();
        assertThat(jwtUtil.extractIssuedAtMillis(token))
                .isBetween(jwtUtil.extractIssuedAt(token).getTime(),
                        jwtUtil.extractIssuedAt(token).getTime() + 999);
        assertThat(jwtUtil.extractExpiration(token)).isAfter(jwtUtil.extractIssuedAt(token));
        assertThat(jwtUtil.getJwtExpirationMs()).isEqualTo(900_000);
    }

    @Test
    void shortOverloadDefaultsCollectionsAndSession() {
        String token = jwtUtil.generateToken(7L, "user@example.com", "CUSTOMER");

        assertThat(jwtUtil.extractPermissions(token)).isEmpty();
        assertThat(jwtUtil.extractCinemaPublicIds(token)).isEmpty();
        assertThat(jwtUtil.extractSessionId(token)).isNull();
        assertThat(jwtUtil.extractClaims(token).get("identityVerified", Boolean.class)).isFalse();
    }

    @Test
    void nullCollectionsAreEncodedAsEmptyLists() {
        String token = jwtUtil.generateToken(7L, "user@example.com", "CUSTOMER", null, null, false, null);

        assertThat(jwtUtil.extractPermissions(token)).isEmpty();
        assertThat(jwtUtil.extractCinemaPublicIds(token)).isEmpty();
    }

    @Test
    void validateTokenRejectsWrongTypeMissingIdentityExpiredAndTamperedTokens() {
        String wrongType = signed("member@example.com", 1L, "refresh", new Date(System.currentTimeMillis() + 60_000));
        String missingSubject = signed(null, 1L, "access", new Date(System.currentTimeMillis() + 60_000));
        String missingUser = signed("member@example.com", null, "access", new Date(System.currentTimeMillis() + 60_000));
        String expired = signed("member@example.com", 1L, "access", Date.from(Instant.now().minusSeconds(1)));
        String valid = jwtUtil.generateToken(1L, "member@example.com", "CUSTOMER");
        String tampered = valid.substring(0, valid.length() - 1) + (valid.endsWith("A") ? "B" : "A");

        assertThat(jwtUtil.validateToken(wrongType)).isFalse();
        assertThat(jwtUtil.validateToken(missingSubject)).isFalse();
        assertThat(jwtUtil.validateToken(missingUser)).isFalse();
        assertThat(jwtUtil.validateToken(expired)).isFalse();
        assertThat(jwtUtil.validateToken(tampered)).isFalse();
        assertThat(jwtUtil.validateToken("malformed")).isFalse();
    }

    @Test
    void extractIssuedAtMillisFallsBackToStandardClaimOrMinimum() {
        Date issuedAt = Date.from(Instant.now().minusSeconds(5)
                .truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
        String standardOnly = Jwts.builder()
                .subject("member@example.com")
                .claim("userId", 1L)
                .claim("tokenType", "access")
                .issuedAt(issuedAt)
                .expiration(Date.from(Instant.now().plusSeconds(60)))
                .signWith(key)
                .compact();
        String withoutIssuedAt = Jwts.builder()
                .subject("member@example.com")
                .claim("userId", 1L)
                .claim("tokenType", "access")
                .expiration(Date.from(Instant.now().plusSeconds(60)))
                .signWith(key)
                .compact();

        assertThat(jwtUtil.extractIssuedAtMillis(standardOnly)).isEqualTo(issuedAt.getTime());
        assertThat(jwtUtil.extractIssuedAtMillis(withoutIssuedAt)).isEqualTo(Long.MIN_VALUE);
    }

    @Test
    void nonListPermissionAndCinemaClaimsAreTreatedAsEmpty() {
        String token = Jwts.builder()
                .subject("member@example.com")
                .claim("userId", 1L)
                .claim("tokenType", "access")
                .claim("permissions", "ANALYTICS_READ")
                .claim("cinemaPublicIds", 123)
                .expiration(Date.from(Instant.now().plusSeconds(60)))
                .signWith(key)
                .compact();

        assertThat(jwtUtil.extractPermissions(token)).isEmpty();
        assertThat(jwtUtil.extractCinemaPublicIds(token)).isEmpty();
    }

    private String signed(String subject, Long userId, String type, Date expiration) {
        var builder = Jwts.builder().claim("tokenType", type).expiration(expiration);
        if (subject != null) {
            builder.subject(subject);
        }
        if (userId != null) {
            builder.claim("userId", userId);
        }
        return builder.signWith(key).compact();
    }
}
