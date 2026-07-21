package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

/**
 * Request body for creating a subject within a curriculum grade.
 * {@code curriculumGradeId} is extracted from the URL path.
 */
public record CurriculumGradeSubjectCreateRequest(
        @NotNull Long subjectId,
        @PositiveOrZero Integer sortOrder
) {}
