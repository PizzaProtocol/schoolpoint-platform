package ru.ildar.schoolpoint.auth.security;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.UnauthorizedException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;

/**
 * Centralized validator for user account access status.
 *
 * <p>Security semantics:
 * <ul>
 *     <li><b>Deleted users</b> are treated as non-existent. They are filtered out
 *         at the data access layer (via {@code findByEmailAndStatus}) before
 *         reaching this validator. This prevents account-state leakage by ensuring
 *         deleted users receive generic "Unauthorized" responses, consistent with
 *         the login flow where they get "Invalid credentials".</li>
 *     <li><b>Blocked users</b> are blocked by moderation and receive specific
 *         "User is blocked" message.</li>
 *     <li><b>PENDING_EMAIL_VERIFICATION users</b> are pending email verification
 *         and receive specific "Email verification required" message.</li>
 *     <li><b>ACTIVE users</b> are the only status allowed to login and access the system.</li>
 * </ul>
 *
 * <p>This validator is used from:
 * <ul>
 *     <li>{@code AuthService.login} — validates status before issuing a JWT</li>
 *     <li>{@code JwtAuthenticationFilter} — validates status on each request
 *         (deleted users are already filtered out via safe repository accessors)</li>
 * </ul>
 */
@Component
public class AccountStatusValidator {

    /**
     * Validates that the user can login (ACTIVE status only).
     * Deleted users should never reach this method - they are filtered at the
     * repository layer via {@code findByEmailAndStatus} to prevent information leakage.
     *
     * @param user the user to validate (must not be deleted)
     * @throws UnauthorizedException if the user is not ACTIVE
     */
    public void validateActive(UserEntity user) {
        if (user.getStatus() != UserStatus.ACTIVE) {
            switch (user.getStatus()) {
                case BLOCKED:
                    throw new UnauthorizedException("User is blocked");
                case PENDING_EMAIL_VERIFICATION:
                    throw new UnauthorizedException("Email verification required");
                case DELETED:
                    // Should never reach here due to repository filtering
                    throw new UnauthorizedException("User is deleted");
                default:
                    throw new UnauthorizedException("User is not active");
            }
        }
    }
}
