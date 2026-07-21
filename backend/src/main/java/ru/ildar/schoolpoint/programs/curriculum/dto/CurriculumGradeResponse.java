package ru.ildar.schoolpoint.programs.curriculum.dto;

import java.time.Instant;

public record CurriculumGradeResponse(
        Long id,
        Long curriculumId,
        String curriculumName,
        Long gradeLevelId,
        String gradeLevelName,
        Integer level,
        int sortOrder,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {}
