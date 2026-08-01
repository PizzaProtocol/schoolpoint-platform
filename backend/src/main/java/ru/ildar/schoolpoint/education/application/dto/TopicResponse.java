package ru.ildar.schoolpoint.education.application.dto;

import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;

import java.time.Instant;
import java.util.UUID;

public record TopicResponse(
    Long id,
    Long curriculumId,
    String curriculumTitle,
    String code,
    String title,
    String description,
    Integer sortOrder,
    Integer estimatedHours,
    TopicStatus status,
    VisibilityScope visibilityScope,
    Integer currentVersion,
    Integer publishedVersion,
    UUID snapshotId,
    Instant createdAt,
    Instant updatedAt
) {}
