package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.UUID;

public record QuizListItemResponse(
        UUID id,
        Long createdBy,
        Instant createdAt,
        Instant updatedAt,
        String title,
        String quizType,
        String status,
        int questionCount
) {
}
