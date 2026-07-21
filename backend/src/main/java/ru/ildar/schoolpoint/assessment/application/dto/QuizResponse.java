package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record QuizResponse(
        UUID id,
        Long createdBy,
        Instant createdAt,
        Instant updatedAt,
        QuizVersionResponse currentVersion
) {
}
