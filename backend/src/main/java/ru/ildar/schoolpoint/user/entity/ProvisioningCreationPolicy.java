package ru.ildar.schoolpoint.user.entity;

import lombok.extern.slf4j.Slf4j;

import java.time.Clock;

/**
 * Creation policy for users created through administrative provisioning.
 *
 * <p>Admin-provisioned users receive a temporary password set by the administrator
 * and must change it on first login. {@code mustChangePassword} is always {@code true}
 * regardless of the assigned role.
 */
@Slf4j
public class ProvisioningCreationPolicy implements UserCreationPolicy {

    @Override
    public CreationAttributes resolve(UserCreationSpec spec, Clock clock) {
        log.info("PROVISIONING_POLICY_EXECUTED: username={}, mustChangePassword={}",
                spec.username(), true);
        return new CreationAttributes(
            UserStatus.ACTIVE,
            true,
            false,
            clock.instant()
        );
    }
}
