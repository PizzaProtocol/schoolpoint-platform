package ru.ildar.schoolpoint.assessment.application.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;

@Component
public class SentenceBuilderContentJsonMapper {

    private final ObjectMapper objectMapper;

    public SentenceBuilderContentJsonMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public SentenceBuilderContent mapContent(String contentJson) {
        if (contentJson == null || contentJson.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(contentJson, SentenceBuilderContent.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot parse content_json as SentenceBuilderContent: " + e.getMessage(), e);
        }
    }

    public String toJson(SentenceBuilderContent content) {
        if (content == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(content);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize SentenceBuilderContent", e);
        }
    }
}
