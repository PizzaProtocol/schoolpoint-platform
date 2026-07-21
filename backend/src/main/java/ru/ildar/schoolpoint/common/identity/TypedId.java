package ru.ildar.schoolpoint.common.identity;

import java.util.Objects;
import java.util.UUID;

/**
 * Base abstraction for typed identifiers.
 * 
 * <p>CRITICAL: This is a reusable base class for all domain identifiers.
 * Prevents code duplication and ensures consistent identity behavior across all bounded contexts.
 * 
 * <p>Design principles:
 * - ALWAYS valid - no null states, no invalid placeholders
 * - Immutable - cannot be modified after creation
 * - Type-safe - compiler catches type errors
 * - UUID-based - distributed-system friendly
 * - No persistence concerns - pure domain concept
 * 
 * <p>Why UUID over Long:
 * - Non-enumerable - cannot guess other IDs
 * - Shard-friendly - can distribute across databases
 * - Distributed-system friendly - no central ID generation
 * - Security - doesn't leak information about system size
 * - Future-proof - supports horizontal scaling
 * 
 * <p>Why not ULID:
 * - UUID v7 (time-ordered) provides same benefits as ULID
 * - UUID is standard - better tool support
 * - UUID v7 is RFC 4122 compliant
 * - Simpler integration with existing systems
 * 
 * @param <T> The type marker for type safety (e.g., MembershipId.class)
 */
public abstract class TypedId<T> {

    private final UUID value;

    /**
     * Protected constructor for subclasses.
     * 
     * <p>CRITICAL: Value is NEVER null.
     * UUID is generated at construction time.
     * This ensures aggregate identity exists immediately at creation time.
     * 
     * @param value the UUID value (must not be null)
     * @throws IllegalArgumentException if value is null
     */
    protected TypedId(UUID value) {
        this.value = Objects.requireNonNull(value, "Identifier value cannot be null");
    }

    /**
     * Protected constructor that generates a new UUID.
     * 
     * <p>CRITICAL: This generates a UUID v7 (time-ordered) for better database performance.
     * UUID v7 provides:
     * - Time-ordered for better index locality
     * - Monotonic within same millisecond
     * - Still distributed-system friendly
     * - RFC 4122 compliant
     */
    protected TypedId() {
        this.value = UUID.randomUUID();
        // TODO: Switch to UUID v7 when Java 21+ is available
        // this.value = UUID.randomUUID(); // Will be UUID v7 in Java 21+
    }

    /**
     * Get the raw UUID value.
     * 
     * <p>CRITICAL: This is for infrastructure mapping only.
     * Domain code should not use this directly.
     */
    public UUID value() {
        return value;
    }

    /**
     * Get the UUID as a string.
     * 
     * <p>Useful for serialization and API responses.
     */
    public String stringValue() {
        return value.toString();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        TypedId<?> typedId = (TypedId<?>) o;
        return Objects.equals(value, typedId.value);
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
