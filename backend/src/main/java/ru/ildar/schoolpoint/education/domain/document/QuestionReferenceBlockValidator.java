package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Валидатор данных QUESTION_REFERENCE блока.
 * <p>
 * Блок хранит только activityId + questionId — Question и Activity
 * остаются единственными источниками данных.
 */
public final class QuestionReferenceBlockValidator implements BlockValidator {

    @Override
    public void validate(JsonNode data) {
        JsonNode activityId = data.get("activityId");
        if (activityId == null || !activityId.isIntegralNumber()) {
            throw new BlockValidationException("QUESTION_REFERENCE requires an integer activityId");
        }
        if (!activityId.canConvertToInt()) {
            throw new BlockValidationException("QUESTION_REFERENCE activityId is out of int range");
        }
        if (activityId.asInt() < 1) {
            throw new BlockValidationException("QUESTION_REFERENCE activityId must be >= 1");
        }

        JsonNode questionId = data.get("questionId");
        if (questionId == null || !questionId.isTextual() || questionId.asText().isBlank()) {
            throw new BlockValidationException("QUESTION_REFERENCE requires a non-blank questionId");
        }
    }
}
