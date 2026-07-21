package ru.ildar.schoolpoint.user.entity;

import java.time.Clock;

/**
 * Creation policy for bootstrap admin accounts.
 *
 * <p>Bootstrap admins are created during system initialization and require
 * password change on first login. Email is not verified initially.
 *
 * <p>This policy is IMMUTABLE and does not store user-specific data.
 */
public class BootstrapAdminCreationPolicy implements UserCreationPolicy {

    @Override
    public CreationAttributes resolve(UserCreationSpec spec, Clock clock) {
        return new CreationAttributes(
                UserStatus.ACTIVE,
                true,
                true,
                clock.instant()
        );
    }
}
