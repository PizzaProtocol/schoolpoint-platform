package ru.ildar.schoolpoint.user.entity;

import java.time.Instant;

/**
 * Immutable creation attributes for UserEntity.
 *
 * <p>Encapsulates lifecycle invariants required for aggregate creation.
 * Initial status is explicitly computed by the policy, not by the entity.
 * Timestamp is passed explicitly to avoid hidden time sources.
 *
 * <p>Role is assigned after creation via {@code UserEntity.setRole()}.
 */
public record CreationAttributes(
        UserStatus initialStatus,
        boolean mustChangePassword,
        boolean bootstrapAccount,
        Instant timestamp
) {

    public CreationAttributes {
        if (timestamp == null) {
            throw new IllegalArgumentException("Timestamp must not be null");
        }
    }
}
