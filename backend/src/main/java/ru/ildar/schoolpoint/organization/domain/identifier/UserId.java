package ru.ildar.schoolpoint.organization.domain.identifier;

import java.util.Objects;

/**
 * Value object identifier for User (from identity context).
 * 
 * <p>Simple, explicit Long-based identifier. No inheritance, no frameworks.
 */
public final class UserId {

    private final Long value;

    private UserId(Long value) {
        this.value = Objects.requireNonNull(value, "UserId value cannot be null");
    }

    public static UserId of(Long value) {
        return new UserId(value);
    }

    public Long value() {
        return value;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        UserId userId = (UserId) o;
        return Objects.equals(value, userId.value);
    }

    @Override
    public int hashCode() {
        return Objects.hash(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
