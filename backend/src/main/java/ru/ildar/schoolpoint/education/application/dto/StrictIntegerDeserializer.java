package ru.ildar.schoolpoint.education.application.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;

import java.io.IOException;

/**
 * Строгий десериализатор Integer: принимает только JSON-целые числа
 * ({@link JsonToken#VALUE_NUMBER_INT}) или {@code null}.
 * Отклоняет строки ("10", ""), булевы (true/false), дробные (1.5),
 * массивы и объекты — без неявной коэрции.
 */
public class StrictIntegerDeserializer extends JsonDeserializer<Integer> {

    @Override
    public Integer deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        JsonToken t = p.currentToken();
        if (t == JsonToken.VALUE_NULL) {
            return null;
        }
        if (t == JsonToken.VALUE_NUMBER_INT) {
            return p.getIntValue();
        }
        throw ctxt.wrongTokenException(p, Integer.class, JsonToken.VALUE_NUMBER_INT,
                "Expected an integer number but got " + t);
    }
}
