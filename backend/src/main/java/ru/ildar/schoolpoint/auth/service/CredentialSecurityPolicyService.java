package ru.ildar.schoolpoint.auth.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.UserEntity;

/**
 * Operation-level credential security policy enforcement.
 *
 * <p>Enforces credential-related security policies for specific operations.
 * All credential-sensitive operations must delegate to this service.
 *
 * <p>Policy rules:
 * <ul>
 *   <li>{@code mustChangePassword} - user must change password before full account usage</li>
 *   <li>Email verification state is derived dynamically from UserStatus</li>
 * </ul>
 */
@Service
public class CredentialSecurityPolicyService {

    /**
     * Validates that the user can access the password-change endpoint.
     *
     * <p>This method does <em>not</em> block on {@code mustChangePassword=true},
     * because the password-change flow is the designated resolution path for that flag.
     * After a successful password change, {@code mustChangePassword} is reset
     * to {@code false} and {@code tokenVersion} is incremented, invalidating
     * all existing JWTs.
     *
     * <p>Email verification is still enforced: if status is PENDING_EMAIL_VERIFICATION,
     * the operation is blocked.
     *
     * @param user the user to validate
     * @throws BusinessException if credential policy is not satisfied
     */
    public void validateCredentialAccessForPasswordChange(UserEntity user) {
        if (!user.isEmailVerified()) {
            throw new BusinessException("Email verification required");
        }
    }

    /**
     * Validates that the user can access the email-change endpoint.
     *
     * <p>Email change is allowed even if {@code mustChangePassword=true},
     * because email verification may be required before password change.
     * However, if the current email is not verified, the operation is blocked.
     *
     * @param user the user to validate
     * @throws BusinessException if credential policy is not satisfied
     */
    public void validateCredentialAccessForEmailChange(UserEntity user) {
        if (!user.isEmailVerified()) {
            throw new BusinessException("Current email must be verified before changing email");
        }
    }
}
