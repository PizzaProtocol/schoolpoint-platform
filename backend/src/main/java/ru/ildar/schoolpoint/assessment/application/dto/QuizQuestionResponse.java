package ru.ildar.schoolpoint.assessment.application.dto;

import java.util.UUID;

public record QuizQuestionResponse(
        UUID id,
        UUID questionVersionId,
        int orderNumber,
        Integer customPoints,
        Integer xpReward,
        boolean required
) {
}
