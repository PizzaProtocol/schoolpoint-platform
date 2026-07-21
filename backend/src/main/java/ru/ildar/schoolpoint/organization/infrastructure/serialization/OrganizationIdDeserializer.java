package ru.ildar.schoolpoint.organization.infrastructure.serialization;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;

import java.io.IOException;

/**
 * Jackson deserializer for OrganizationId.
 */
public class OrganizationIdDeserializer extends JsonDeserializer<OrganizationId> {

    @Override
    public OrganizationId deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String value = p.getValueAsString();
        if (value == null || value.isBlank()) {
            return null;
        }
        return OrganizationId.of(value);
    }
}
