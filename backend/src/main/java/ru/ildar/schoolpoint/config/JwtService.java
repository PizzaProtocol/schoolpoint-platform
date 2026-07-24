package ru.ildar.schoolpoint.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.auth.dto.JwtClaimNames;
import ru.ildar.schoolpoint.auth.dto.JwtClaims;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import javax.crypto.SecretKey;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Objects;

@Service
public class JwtService {

    private static final long MAX_EXPIRATION_MILLIS = Duration.ofDays(30).toMillis();
    private static final String EXPECTED_TOKEN_TYPE = JwtClaimNames.TOKEN_TYPE_ACCESS;
    private static final String CONFIG_ERROR_PREFIX = "Invalid JWT configuration: ";

    private final SecretKey signingKey;
    private final long expirationMillis;
    private final Clock clock;
    private final JwtParser jwtParser;
    private final String issuer;
    private final String audience;

    public JwtService(
            JwtProperties jwtProperties,
            @Qualifier("utcClock") Clock clock) {
        this.signingKey = createSigningKey(jwtProperties.secret());
        this.expirationMillis = validateExpiration(jwtProperties.expiration());
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
        this.issuer = jwtProperties.issuer();
        this.audience = jwtProperties.audience();
        this.jwtParser = createJwtParser(signingKey, this.clock, this.issuer, this.audience,
                jwtProperties.clockSkewSeconds());
    }

    private static JwtParser createJwtParser(SecretKey signingKey, Clock clock, String issuer,
                                             String audience, int clockSkewSeconds) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .clockSkewSeconds(clockSkewSeconds)
                .clock(() -> Date.from(clock.instant()))
                .requireIssuer(issuer)
                .requireAudience(audience)
                .require(JwtClaimNames.TOKEN_TYPE, EXPECTED_TOKEN_TYPE)
                .build();
    }

    private static SecretKey createSigningKey(String secret) {
        Objects.requireNonNull(secret, "JWT secret must not be null");
        if (secret.isBlank()) {
            throw new IllegalStateException(CONFIG_ERROR_PREFIX + "secret must not be blank");
        }
        byte[] keyBytes;
        try {
            keyBytes = Decoders.BASE64.decode(secret);
        } catch (RuntimeException base64Ex) {
            try {
                keyBytes = Decoders.BASE64URL.decode(secret);
            } catch (RuntimeException base64UrlEx) {
                throw new IllegalStateException(
                        CONFIG_ERROR_PREFIX + "secret must be a Base64 or Base64URL-encoded HMAC key. "
                        + "Generate one with: openssl rand -base64 32", base64Ex);
            }
        }
        if (keyBytes.length < 32) {
            throw new IllegalStateException(
                    CONFIG_ERROR_PREFIX + "secret decodes to " + keyBytes.length
                    + " bytes, minimum is 32 for HS256. "
                    + "Generate a key with: openssl rand -base64 32");
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }

    private static long validateExpiration(Duration expiration) {
        if (expiration == null || expiration.isNegative() || expiration.isZero()) {
            throw new IllegalStateException(
                    CONFIG_ERROR_PREFIX + "expiration must be a positive duration");
        }
        long millis = expiration.toMillis();
        if (millis > MAX_EXPIRATION_MILLIS) {
            throw new IllegalStateException(
                    CONFIG_ERROR_PREFIX + "expiration must not exceed 30 days");
        }
        return millis;
    }

    public String generateAccessToken(UserEntity user) {
        Objects.requireNonNull(user, "user must not be null");
        Objects.requireNonNull(user.getId(), "user id must not be null");
        Objects.requireNonNull(user.getTokenVersion(), "tokenVersion must not be null");

        Instant now = clock.instant();
        Instant expiry = calculateExpiry(now);

        var builder = buildAccessToken(user.getId(), user.getTokenVersion(), user.getTenantId(), now, expiry);

        return builder.signWith(signingKey, Jwts.SIG.HS256).compact();
    }

    public long getExpirationMillis() {
        return expirationMillis;
    }

    private io.jsonwebtoken.JwtBuilder buildAccessToken(Long userId, Long tokenVersion, Long tenantId, Instant now, Instant expiry) {
        var builder = Jwts.builder()
                .id(java.util.UUID.randomUUID().toString())
                .subject(String.valueOf(userId))
                .issuer(issuer)
                .audience().add(audience).and()
                .claim(JwtClaimNames.TOKEN_VERSION, tokenVersion)
                .claim(JwtClaimNames.TOKEN_TYPE, JwtClaimNames.TOKEN_TYPE_ACCESS)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiry));
        if (tenantId != null) {
            builder.claim(JwtClaimNames.TENANT_ID, tenantId);
        }
        return builder;
    }

    private Instant calculateExpiry(Instant now) {
        return now.plusMillis(expirationMillis);
    }

    public JwtClaims extractClaims(String token) {
        Objects.requireNonNull(token, "token must not be null");
        if (token.isBlank()) {
            throw new IllegalArgumentException("token must not be blank");
        }

        Claims claims = jwtParser.parseSignedClaims(token).getPayload();
        return JwtClaims.fromClaims(claims);
    }

    public Long extractSubjectIgnoringExpiration(String token) {
        Objects.requireNonNull(token, "token must not be null");
        if (token.isBlank()) {
            return null;
        }
        try {
            Claims claims = jwtParser.parseSignedClaims(token).getPayload();
            String subject = claims.getSubject();
            return subject != null ? Long.parseLong(subject) : null;
        } catch (ExpiredJwtException e) {
            String subject = e.getClaims().getSubject();
            return subject != null ? Long.parseLong(subject) : null;
        } catch (Exception e) {
            return null;
        }
    }
}