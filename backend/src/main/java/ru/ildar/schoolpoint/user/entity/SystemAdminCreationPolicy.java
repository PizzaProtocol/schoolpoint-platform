package ru.ildar.schoolpoint.user.entity;

import java.time.Clock;

public class SystemAdminCreationPolicy implements UserCreationPolicy {

    @Override
    public CreationAttributes resolve(UserCreationSpec spec, Clock clock) {
        return new CreationAttributes(
            UserStatus.ACTIVE,
            true,
            false,
            clock.instant()
        );
    }
}
