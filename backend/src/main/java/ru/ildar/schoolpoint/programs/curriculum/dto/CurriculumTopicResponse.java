package ru.ildar.schoolpoint.programs.curriculum.dto;

import java.time.Instant;

public record CurriculumTopicResponse(
        Long id,
        Long curriculumGradeSubjectId,
        String name,
        String code,
        String description,
        int sortOrder,
        boolean active,
        Long version,
        Instant createdAt,
        Instant updatedAt
) {}
