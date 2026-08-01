package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.auth.model.PasswordExpirationResult;
import ru.ildar.schoolpoint.auth.model.PasswordStatus;
import ru.ildar.schoolpoint.config.PasswordProperties;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.util.ReflectionTestUtils.setField;

class PasswordExpirationPolicyTest {

    private static final Instant NOW = Instant.parse("2025-04-01T00:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

    private static final PasswordProperties PROPERTIES = new PasswordProperties(
            new PasswordProperties.History(false, 5),
            new PasswordProperties.Expiration(true, 90, 14)
    );

    private final PasswordExpirationPolicy policy = new PasswordExpirationPolicy(PROPERTIES, CLOCK);

    private UserEntity systemAdminChangedAt(Instant changedAt) {
        UserEntity user = UserTestBuilder.aUser().withRole("SYSTEM_ADMIN").build();
        if (changedAt != null) {
            user.updatePassword("$2a$10$hash", changedAt);
        }
        return user;
    }

    @Test
    void recentPassword_isValid() {
        UserEntity user = systemAdminChangedAt(NOW.minusSeconds(86400));
        PasswordExpirationResult result = policy.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.VALID);
        assertThat(result.daysRemaining()).isEqualTo(89L);
    }

    @Test
    void expiredPassword_isExpiredWithNegativeDays() {
        UserEntity user = systemAdminChangedAt(NOW.minusSeconds(100L * 86400));
        PasswordExpirationResult result = policy.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.EXPIRED);
        assertThat(result.daysRemaining()).isNegative();
    }

    @Test
    void passwordInsideWarningWindow_isExpiresSoon() {
        UserEntity user = systemAdminChangedAt(NOW.minusSeconds(85L * 86400));
        PasswordExpirationResult result = policy.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.EXPIRES_SOON);
        assertThat(result.daysRemaining()).isEqualTo(5L);
    }

    @Test
    void nonSystemAdmin_hasNoExpiration() {
        UserEntity user = UserTestBuilder.aUser().withRole("STUDENT").build();
        user.updatePassword("$2a$10$hash", NOW.minusSeconds(500L * 86400));

        PasswordExpirationResult result = policy.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.VALID);
        assertThat(result.daysRemaining()).isNull();
    }

    @Test
    void nullPasswordChangedAt_fallsBackToCreatedAt() {
        UserEntity user = UserTestBuilder.aUser().withRole("SYSTEM_ADMIN").build();
        setField(user, "createdAt", NOW.minusSeconds(100L * 86400));

        PasswordExpirationResult result = policy.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.EXPIRED);
    }

    @Test
    void nullPasswordChangedAtAndCreatedAt_isValid() {
        UserEntity user = UserTestBuilder.aUser().withRole("SYSTEM_ADMIN").build();
        PasswordExpirationResult result = policy.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.VALID);
        assertThat(result.daysRemaining()).isNull();
    }

    @Test
    void disabledExpiration_isAlwaysValid() {
        PasswordExpirationPolicy disabled = new PasswordExpirationPolicy(
                new PasswordProperties(
                        new PasswordProperties.History(false, 5),
                        new PasswordProperties.Expiration(false, 90, 14)),
                CLOCK);
        UserEntity user = systemAdminChangedAt(NOW.minusSeconds(500L * 86400));

        PasswordExpirationResult result = disabled.evaluate(user);

        assertThat(result.status()).isEqualTo(PasswordStatus.VALID);
        assertThat(result.daysRemaining()).isNull();
    }
}
