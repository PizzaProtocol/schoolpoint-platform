package ru.ildar.schoolpoint.organization.infrastructure.serialization;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;

import java.io.IOException;

/**
 * Jackson deserializer for MembershipId.
 * 
 * <p>CRITICAL: This is an infrastructure component for JSON deserialization.
 * Domain layer remains pure - no Jackson annotations in domain identifiers.
 */
public class MembershipIdDeserializer extends JsonDeserializer<MembershipId> {

    @Override
    public MembershipId deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String value = p.getValueAsString();
        if (value == null || value.isBlank()) {
            return null;
        }
        return MembershipId.of(value);
    }
}
