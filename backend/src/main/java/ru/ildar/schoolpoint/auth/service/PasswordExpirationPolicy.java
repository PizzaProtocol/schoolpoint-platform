package ru.ildar.schoolpoint.auth.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.model.PasswordExpirationResult;
import ru.ildar.schoolpoint.auth.model.PasswordStatus;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.config.PasswordProperties;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Computes the password-lifetime status of a user.
 *
 * <p>This policy is <b>pure</b> — it never mutates the user or writes to the
 * database. It only answers the question "what is the current password state?".
 * State changes on expiration are performed by {@link PasswordService#markPasswordExpired}.
 *
 * <p>Currently expiration applies to {@code SYSTEM_ADMIN} accounts only
 * ({@code app.password.expiration.system-admin-days}, default 90). Other roles
 * have no password lifetime.
 */
@Component
public class PasswordExpirationPolicy {

    private final PasswordProperties properties;
    private final Clock clock;

    public PasswordExpirationPolicy(PasswordProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /**
     * Evaluates the password-lifetime status of the user.
     *
     * @param user the user to evaluate
     * @return the evaluation result
     */
    public PasswordExpirationResult evaluate(UserEntity user) {
        PasswordProperties.Expiration expiration = properties.expiration();

        if (!expiration.enabled() || !isSystemAdmin(user)) {
            return new PasswordExpirationResult(PasswordStatus.VALID, null);
        }

        Instant changedAt = user.getPasswordChangedAt() != null
                ? user.getPasswordChangedAt()
                : user.getCreatedAt();
        if (changedAt == null) {
            return new PasswordExpirationResult(PasswordStatus.VALID, null);
        }

        Instant now = clock.instant();
        long daysSinceChange = ChronoUnit.DAYS.between(changedAt, now);
        long daysRemaining = expiration.systemAdminDays() - daysSinceChange;

        if (daysRemaining < 0) {
            return new PasswordExpirationResult(PasswordStatus.EXPIRED, daysRemaining);
        }
        if (daysRemaining <= expiration.warnBeforeDays()) {
            return new PasswordExpirationResult(PasswordStatus.EXPIRES_SOON, daysRemaining);
        }
        return new PasswordExpirationResult(PasswordStatus.VALID, daysRemaining);
    }

    private static boolean isSystemAdmin(UserEntity user) {
        return user.getRole() != null
                && user.getRole().getCode() == RoleCode.SYSTEM_ADMIN;
    }
}
