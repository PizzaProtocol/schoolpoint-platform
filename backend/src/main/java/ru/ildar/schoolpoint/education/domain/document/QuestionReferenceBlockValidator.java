package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.regex.Pattern;

/**
 * Валидатор данных QUESTION_REFERENCE блока.
 * <p>
 * Блок хранит только activityId + questionId — Question и Activity
 * остаются единственными источниками данных. Optional audioAssetId/audioTitle
 * описывают lesson-owned AUDIO, прикреплённое к интерактивному PDF/изображению.
 */
public final class QuestionReferenceBlockValidator implements BlockValidator {

    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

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

        JsonNode audioAssetId = data.get("audioAssetId");
        if (audioAssetId != null && !audioAssetId.isNull()) {
            if (!audioAssetId.isTextual() || !UUID_PATTERN.matcher(audioAssetId.asText()).matches()) {
                throw new BlockValidationException("QUESTION_REFERENCE audioAssetId must be a valid UUID");
            }
        }

        JsonNode audioTitle = data.get("audioTitle");
        if (audioTitle != null && !audioTitle.isNull()) {
            if (!audioTitle.isTextual()) {
                throw new BlockValidationException("QUESTION_REFERENCE audioTitle must be a string");
            }
            if (audioTitle.asText().length() > DocumentLimits.MAX_TITLE_LENGTH) {
                throw new BlockValidationException(
                        "QUESTION_REFERENCE audioTitle exceeds max length: " + DocumentLimits.MAX_TITLE_LENGTH);
            }
        }
    }
}
