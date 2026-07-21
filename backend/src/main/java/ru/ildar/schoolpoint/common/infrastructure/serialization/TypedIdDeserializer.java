package ru.ildar.schoolpoint.common.infrastructure.serialization;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import ru.ildar.schoolpoint.common.identity.TypedId;

import java.io.IOException;
import java.util.UUID;

/**
 * Jackson deserializer for TypedId value objects.
 * 
 * <p>CRITICAL: This is an infrastructure component for JSON deserialization.
 * Domain layer remains pure - no Jackson annotations in domain identifiers.
 * 
 * <p>Responsibilities:
 * - Deserialize UUID string to TypedId for JSON
 * - Clean API request handling
 * - Isolate deserialization concerns from domain
 * 
 * <p>Design principles:
 * - Deserializes from UUID string
 * - Infrastructure-only concern
 * 
 * <p>Note: This is a generic deserializer. However, Jackson requires specific deserializers
 * for each type. In practice, you'll need specific deserializers for each identifier type
 * or use a custom deserialization strategy.
 */
public class TypedIdDeserializer extends JsonDeserializer<TypedId<?>> {

    @Override
    public TypedId<?> deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String value = p.getValueAsString();
        if (value == null || value.isBlank()) {
            return null;
        }
        
        try {
            UUID uuid = UUID.fromString(value);
            // Note: This generic deserializer cannot reconstruct the specific type
            // In practice, use specific deserializers for each identifier type
            // See MembershipIdDeserializer, UserIdDeserializer, OrganizationIdDeserializer
            throw new UnsupportedOperationException(
                "Generic TypedIdDeserializer cannot reconstruct specific type. " +
                "Use specific deserializer for each identifier type."
            );
        } catch (IllegalArgumentException e) {
            throw new IOException("Invalid UUID string: " + value, e);
        }
    }
}
