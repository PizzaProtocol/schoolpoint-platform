package ru.ildar.schoolpoint.programs.curriculum.dto;

import java.time.Instant;

public record CurriculumGradeSubjectResponse(
        Long id,
        Long curriculumGradeId,
        Long subjectId,
        String subjectName,
        int sortOrder,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {}
