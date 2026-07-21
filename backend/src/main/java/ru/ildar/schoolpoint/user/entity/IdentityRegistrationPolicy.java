package ru.ildar.schoolpoint.user.entity;

import java.time.Clock;

/**
 * Creation policy for identity/registration flow.
 *
 * <p>Users created via identity/registration have role assigned later via Membership.
 * Email verification is required if email is present - this is mandatory for SchoolPoint.
 *
 * <p>This policy is IMMUTABLE and does not store user-specific data.
 */
public class IdentityRegistrationPolicy implements UserCreationPolicy {

    @Override
    public CreationAttributes resolve(UserCreationSpec spec, Clock clock) {
        // Business reality: email verification is mandatory for registration with email
        UserStatus initialStatus = (spec.email() != null && !spec.email().isBlank())
            ? UserStatus.PENDING_EMAIL_VERIFICATION
            : UserStatus.ACTIVE;

        return new CreationAttributes(
                initialStatus,
                false,
                false,
                clock.instant()
        );
    }
}
