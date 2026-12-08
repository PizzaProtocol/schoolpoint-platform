package ru.ildar.schoolpoint.assessment.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * DTO для педагогической рекомендации, передаваемой на клиент.
 * 
 * <p>Содержит только поля, нужные для отображения в UI.
 * Не содержит внутренних узлов AST (sourceNodes).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record RecommendationDto(
        String type,
        String text,
        String severity
) {
    public RecommendationDto {
        if (type == null || type.isBlank()) throw new IllegalArgumentException("type must not be blank");
        if (text == null || text.isBlank()) throw new IllegalArgumentException("text must not be blank");
        if (severity == null || severity.isBlank()) throw new IllegalArgumentException("severity must not be blank");
    }
}
