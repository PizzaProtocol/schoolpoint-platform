package ru.ildar.schoolpoint.organization.domain.identifier;

import java.util.Objects;
import java.util.UUID;

/**
 * Value object identifier for Organization aggregate.
 * 
 * <p>Simple, explicit UUID-based identifier. No inheritance, no frameworks.
 */
public final class OrganizationId {

    private final UUID value;

    private OrganizationId(UUID value) {
        this.value = Objects.requireNonNull(value, "OrganizationId value cannot be null");
    }

    public static OrganizationId newId() {
        return new OrganizationId(UUID.randomUUID());
    }

    public static OrganizationId of(UUID value) {
        return new OrganizationId(value);
    }

    public static OrganizationId of(String value) {
        Objects.requireNonNull(value, "UUID string cannot be null");
        try {
            return new OrganizationId(UUID.fromString(value));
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
        OrganizationId that = (OrganizationId) o;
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
