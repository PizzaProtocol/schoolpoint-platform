package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record QuestionResponse(
        UUID id,
        Long createdBy,
        Long activityId,
        QuestionVersionResponse currentVersion,
        QuestionVersionResponse publishedVersion,
        UUID snapshotId,
        Instant createdAt,
        Instant updatedAt,
        long version,
        List<QuestionVersionResponse> versions
) {
}
