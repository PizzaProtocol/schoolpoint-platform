# Minimal Jackson Mapping for UUID Identifiers

## Executive Summary

Simple, pragmatic Jackson serialization for UUID-based value object identifiers. No frameworks, no magic, just explicit serializers/deserializers.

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
    public String toString() {
        return value.toString();
    }
}
```

## Jackson Serializer

```java
public class MembershipIdSerializer extends JsonSerializer<MembershipId> {

    @Override
    public void serialize(MembershipId value, JsonGenerator gen, SerializerProvider provider) 
            throws IOException {
        if (value == null) {
            gen.writeNull();
        } else {
            gen.writeString(value.value().toString());
        }
    }
}
```

## Jackson Deserializer

```java
public class MembershipIdDeserializer extends JsonDeserializer<MembershipId> {

    @Override
    public MembershipId deserialize(JsonParser p, DeserializationContext ctxt) 
            throws IOException {
        String value = p.getValueAsString();
        if (value == null || value.isBlank()) {
            return null;
        }
        return MembershipId.of(value);
    }
}
```

## DTO with Identifier

```java
public record MembershipResponse(
    @JsonSerialize(using = MembershipIdSerializer.class)
    @JsonDeserialize(using = MembershipIdDeserializer.class)
    MembershipId id,

    @JsonSerialize(using = UserIdSerializer.class)
    @JsonDeserialize(using = UserIdDeserializer.class)
    UserId userId,

    @JsonSerialize(using = OrganizationIdSerializer.class)
    @JsonDeserialize(using = OrganizationIdDeserializer.class)
    OrganizationId organizationId,

    MembershipRole role,
    MembershipStatus status
) {}
```

## JSON Output

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "userId": "550e8400-e29b-41d4-a716-446655440001",
  "organizationId": "550e8400-e29b-41d4-a716-446655440002",
  "role": "ADMIN",
  "status": "ACTIVE"
}
```

## Alternative: String DTOs

For simpler API contracts, use strings in DTOs and convert in service:

```java
public record MembershipResponse(
    String id,              // UUID string
    String userId,          // UUID string
    String organizationId,  // UUID string
    MembershipRole role,
    MembershipStatus status
) {}
```

Service conversion:
```java
public MembershipResponse toResponse(Membership membership) {
    return new MembershipResponse(
        membership.getId().toString(),
        membership.getUserId().value().toString(),
        membership.getOrganizationId().value().toString(),
        membership.getRole(),
        membership.getStatus()
    );
}
```

## Key Points

1. **Simple serializers** - One serializer per identifier type
2. **Explicit annotations** - Clear what's being serialized
3. **String output** - Clean JSON, standard UUID format
4. **Type-safe** - Compiler catches type errors
5. **Domain pure** - No Jackson annotations in domain identifiers

## Why This Works

- **Minimal complexity** - No generic frameworks
- **Explicit** - Clear what each serializer does
- **Type-safe** - Compile-time type checking
- **Maintainable** - Any senior Java developer understands it in 30 seconds
- **No magic** - No reflection, no hidden behavior

## Recommendation

For SchoolPoint's modular monolith, use **string DTOs** for simplicity:

- Less boilerplate
- Easier to understand
- No custom serializers needed
- Conversion happens in service layer
- Domain remains pure
