package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.PositiveOrZero;

/**
 * Request body for partially updating a subject in a curriculum grade.
 * All fields are optional — only provided fields are updated.
 *
 * @param subjectId New subject (null = unchanged)
 * @param sortOrder New sort order (null = unchanged)
 */
public record CurriculumGradeSubjectPatchRequest(
        Long subjectId,
        @PositiveOrZero Integer sortOrder
) {}
