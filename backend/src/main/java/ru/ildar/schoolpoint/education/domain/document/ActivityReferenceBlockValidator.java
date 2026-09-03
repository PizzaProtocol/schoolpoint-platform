package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.Set;

/**
 * Валидатор данных ACTIVITY_REFERENCE блока (CAR-3).
 * <p>
 * Блок хранит только reference/activityId — Activity остаётся
 * единственным источником данных упражнения.
 */
public final class ActivityReferenceBlockValidator implements BlockValidator {

    private static final Set<String> VALID_ACTIVITY_TYPES = Set.of(
            "QUIZ", "MEDIA", "TASK", "ASSIGNMENT", "VIDEO",
            "DOCUMENT", "FLASHCARDS", "GAME", "SIMULATION"
    );

    private static final Set<String> VALID_DIFFICULTY = Set.of("EASY", "MEDIUM", "HARD");

    @Override
    public void validate(JsonNode data) {
        JsonNode activityId = data.get("activityId");
        if (activityId == null || !activityId.isIntegralNumber()) {
            throw new BlockValidationException("ACTIVITY_REFERENCE requires an integer activityId");
        }
        if (!activityId.canConvertToInt()) {
            throw new BlockValidationException("ACTIVITY_REFERENCE activityId is out of int range");
        }
        int id = activityId.asInt();
        if (id < 1) {
            throw new BlockValidationException("ACTIVITY_REFERENCE activityId must be >= 1");
        }

        JsonNode title = data.get("title");
        if (title != null && title.isTextual() && title.asText().length() > DocumentLimits.MAX_ALT_LENGTH) {
            throw new BlockValidationException("ACTIVITY_REFERENCE title exceeds max length: " + DocumentLimits.MAX_ALT_LENGTH);
        }

        JsonNode activityType = data.get("activityType");
        if (activityType != null && activityType.isTextual()) {
            if (!VALID_ACTIVITY_TYPES.contains(activityType.asText())) {
                throw new BlockValidationException("ACTIVITY_REFERENCE has invalid activityType: " + activityType.asText());
            }
        }

        JsonNode difficulty = data.get("difficulty");
        if (difficulty != null && difficulty.isTextual()) {
            if (!VALID_DIFFICULTY.contains(difficulty.asText())) {
                throw new BlockValidationException("ACTIVITY_REFERENCE has invalid difficulty: " + difficulty.asText());
            }
        }

        assertIntRange(data, "basePoints", 0, 10_000);
        assertIntRange(data, "questionCount", 0, 10_000);
    }

    private void assertIntRange(JsonNode data, String field, int min, int max) {
        JsonNode value = data.get(field);
        if (value == null) return;
        if (!value.isIntegralNumber()) {
            throw new BlockValidationException("ACTIVITY_REFERENCE " + field + " must be an integer");
        }
        if (!value.canConvertToInt()) {
            throw new BlockValidationException("ACTIVITY_REFERENCE " + field + " is out of int range");
        }
        int intVal = value.asInt();
        if (intVal < min || intVal > max) {
            throw new BlockValidationException("ACTIVITY_REFERENCE " + field + " must be in [" + min + ", " + max + "]");
        }
    }
}
