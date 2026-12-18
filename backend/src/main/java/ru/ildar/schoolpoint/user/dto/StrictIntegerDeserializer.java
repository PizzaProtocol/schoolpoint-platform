package ru.ildar.schoolpoint.user.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;

import java.io.IOException;

/**
 * Десериализатор {@link Integer}, который принимает только JSON-число без дробной части.
 * Строковые значения (включая числовые строки вроде {@code "7"}), дробные значения
 * (например, {@code 7.5}) и любые другие токены отклоняются с {@code MismatchedInputException},
 * который Spring оборачивает в {@code HttpMessageNotReadableException}.
 */
public class StrictIntegerDeserializer extends JsonDeserializer<Integer> {

    @Override
    public Integer deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        JsonToken t = p.currentToken();
        if (t == JsonToken.VALUE_NUMBER_INT) {
            return p.getIntValue();
        }
        if (t == JsonToken.VALUE_NUMBER_FLOAT) {
            throw MismatchedInputException.from(p, Integer.class, "Floating-point value not allowed for integer field");
        }
        if (t == JsonToken.VALUE_STRING) {
            throw MismatchedInputException.from(p, Integer.class, "String value not allowed for integer field");
        }
        throw MismatchedInputException.from(p, Integer.class, "Expected integer value but got " + t);
    }
}
