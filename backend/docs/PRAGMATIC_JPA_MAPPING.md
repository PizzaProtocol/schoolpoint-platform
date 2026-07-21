# Minimal JPA Mapping for UUID Identifiers

## Executive Summary

Simple, pragmatic JPA mapping for UUID-based value object identifiers. No frameworks, no magic, just explicit converters.

## Identifier Implementation

```java
public final class MembershipId {
    private final UUID value;

    private MembershipId(UUID value) {
        this.value = Objects.requireNonNull(value, "MembershipId value cannot be null");
    }

    public static MembershipId newId() {
        return new MembershipId(UUID.randomUUID());
    }

    public static MembershipId of(UUID value) {
        return new MembershipId(value);
    }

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
```

## JPA AttributeConverter

```java
@Converter(autoApply = true)
public class MembershipIdConverter implements AttributeConverter<MembershipId, UUID> {

    @Override
    public UUID convertToDatabaseColumn(MembershipId attribute) {
        if (attribute == null) {
            return null;
        }
        return attribute.value();
    }

    @Override
    public MembershipId convertToEntityAttribute(UUID dbData) {
        if (dbData == null) {
            return null;
        }
        return MembershipId.of(dbData);
    }
}
```

## Aggregate Mapping

```java
@Entity
@Table(name = "memberships")
public class Membership {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UserId userId;

    @Column(name = "organization_id", nullable = false, updatable = false)
    private OrganizationId organizationId;

    // ... other fields
}
```

## Database Schema

```sql
CREATE TABLE memberships (
    id UUID NOT NULL PRIMARY KEY,
    user_id UUID NOT NULL,
    organization_id UUID NOT NULL,
    -- ... other columns
    CONSTRAINT uk_memberships_user_organization UNIQUE (user_id, organization_id)
);
```

## JPA Repository

```java
public interface JpaMembershipRepository extends JpaRepository<Membership, UUID> {

    @Query("SELECT m FROM Membership m WHERE m.userId.value = :userId AND m.organizationId.value = :organizationId")
    Optional<Membership> findByUserAndOrganization(
        @Param("userId") UUID userId,
        @Param("organizationId") UUID organizationId
    );
}
```

## Key Points

1. **Simple converters** - One converter per identifier type
2. **Auto-apply** - `@Converter(autoApply = true)` applies automatically
3. **Explicit mapping** - No magic, clear what's happening
4. **Type-safe** - Compiler catches type errors
5. **Domain pure** - No JPA annotations in domain identifiers

## Why This Works

- **Minimal complexity** - No generic frameworks
- **Explicit** - Clear what each converter does
- **Type-safe** - Compile-time type checking
- **Maintainable** - Any senior Java developer understands it in 30 seconds
- **No magic** - No reflection, no hidden behavior
