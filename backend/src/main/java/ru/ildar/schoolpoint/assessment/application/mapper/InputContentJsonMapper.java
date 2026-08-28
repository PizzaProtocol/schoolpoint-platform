package ru.ildar.schoolpoint.assessment.application.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;

/**
 * Десериализация {@code content_json} (JSONB) в {@link InputQuestionContent}.
 *
 * <p>Используется MapStruct через {@code @Mapper(uses = ...)}.
 */
@Component
public class InputContentJsonMapper {

    private final ObjectMapper objectMapper;

    public InputContentJsonMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public InputQuestionContent mapContent(String contentJson) {
        if (contentJson == null || contentJson.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(contentJson, InputQuestionContent.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(
                    "Cannot parse content_json of question version: " + e.getMessage(), e);
        }
    }
}