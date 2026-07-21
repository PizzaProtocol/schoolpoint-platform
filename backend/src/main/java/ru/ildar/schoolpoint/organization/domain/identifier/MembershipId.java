package ru.ildar.schoolpoint.organization.domain.identifier;

import java.util.Objects;
import java.util.UUID;

/**
 * Value object identifier for Membership aggregate.
 * 
 * <p>Simple, explicit UUID-based identifier. No inheritance, no frameworks.
 * 
 * <p>Design principles:
 * - ALWAYS valid - UUID generated at construction time
 * - Immutable - cannot be modified after creation
 * - Type-safe - compiler catches type errors
 * - Simple - understandable in 30 seconds
 * 
 * <p>Benefits over Long:
 * - Non-enumerable - cannot guess other IDs
 * - Shard-friendly - can distribute across databases
 * - Security - doesn't leak system size
 */
public final class MembershipId {

    private final UUID value;

    private MembershipId(UUID value) {
        this.value = Objects.requireNonNull(value, "MembershipId value cannot be null");
    }

    /**
     * Create a new MembershipId with a generated UUID.
     * 
     * <p>Use this when creating a new aggregate.
     */
    public static MembershipId newId() {
        return new MembershipId(UUID.randomUUID());
    }

    /**
     * Reconstruct a MembershipId from an existing UUID.
     * 
     * <p>Used by infrastructure for reconstruction from persistence.
     */
    public static MembershipId of(UUID value) {
        return new MembershipId(value);
    }

    /**
     * Reconstruct a MembershipId from a UUID string.
     * 
     * <p>Used by infrastructure for reconstruction from persistence or API requests.
     */
    public static MembershipId of(String value) {
        Objects.requireNonNull(value, "UUID string cannot be null");
        try {
            return new MembershipId(UUID.fromString(value));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid UUID string: " + value, e);
        }
    }

    public UUID value() {
        return value;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        MembershipId that = (MembershipId) o;
        return Objects.equals(value, that.value);
    }

    @Override
    public int hashCode() {
        return Objects.hash(value);
    }

    @Override
    public String toString() {
        return value.toString();
    }
}
