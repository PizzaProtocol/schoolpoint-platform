package ru.ildar.schoolpoint.user.entity;

import java.time.Clock;

/**
 * Creation policy for active users with assigned roles.
 *
 * <p>Used for creating users that are immediately active with verified email.
 * This policy is IMMUTABLE and encapsulates specific role-driven initial status resolution.
 */
public class ActiveUserCreationPolicy implements UserCreationPolicy {

    @Override
    public CreationAttributes resolve(UserCreationSpec spec, Clock clock) {
        return new CreationAttributes(
                UserStatus.ACTIVE,
                false,
                false,
                clock.instant()
        );
    }
}
