package ru.ildar.schoolpoint.user.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;

import java.io.IOException;

/**
 * Десериализатор {@link Integer}, который отвергает дробные значения (например, {@code 7.5}).
 * Строка, которую можно распарсить как целое число (например, {@code "7"}), принимается,
 * так как Jackson по умолчанию приводит её к {@link Integer}.
 * Нецелые числа и неконвертируемые строки приводят к {@code MismatchedInputException},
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
            String str = p.getText().trim();
            try {
                return Integer.parseInt(str);
            } catch (NumberFormatException e) {
                throw MismatchedInputException.from(p, Integer.class, "Cannot parse string as integer: " + str);
            }
        }
        throw MismatchedInputException.from(p, Integer.class, "Expected integer value but got " + t);
    }
}
