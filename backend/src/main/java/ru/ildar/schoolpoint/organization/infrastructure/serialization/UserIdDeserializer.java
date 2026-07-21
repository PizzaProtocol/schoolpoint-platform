package ru.ildar.schoolpoint.organization.infrastructure.serialization;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;

import java.io.IOException;

/**
 * Jackson deserializer for UserId.
 */
public class UserIdDeserializer extends JsonDeserializer<UserId> {

    @Override
    public UserId deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        // Accept either numeric or string numeric values
        if (p.getCurrentToken().isNumeric()) {
            return UserId.of(p.getLongValue());
        }
        String text = p.getValueAsString();
        if (text == null || text.isBlank()) {
            return null;
        }
        try {
            return UserId.of(Long.parseLong(text));
        } catch (NumberFormatException ex) {
            throw new IOException("Invalid UserId value, expected Long: " + text, ex);
        }
    }
}
