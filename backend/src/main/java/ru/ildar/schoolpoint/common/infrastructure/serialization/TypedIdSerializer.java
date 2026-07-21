package ru.ildar.schoolpoint.common.infrastructure.serialization;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import ru.ildar.schoolpoint.common.identity.TypedId;

import java.io.IOException;

/**
 * Jackson serializer for TypedId value objects.
 * 
 * <p>CRITICAL: This is an infrastructure component for JSON serialization.
 * Domain layer remains pure - no Jackson annotations in domain identifiers.
 * 
 * <p>Responsibilities:
 * - Serialize TypedId to UUID string for JSON
 * - Clean API responses
 * - Isolate serialization concerns from domain
 * 
 * <p>Design principles:
 * - Serializes to UUID string (not object)
 * - Clean JSON output
 * - Infrastructure-only concern
 */
public class TypedIdSerializer extends JsonSerializer<TypedId<?>> {

    @Override
    public void serialize(TypedId<?> value, JsonGenerator gen, SerializerProvider provider) throws IOException {
        if (value == null) {
            gen.writeNull();
        } else {
            gen.writeString(value.stringValue());
        }
    }
}
