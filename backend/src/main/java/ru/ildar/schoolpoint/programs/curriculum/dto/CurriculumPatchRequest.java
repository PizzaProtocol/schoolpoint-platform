package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * Request body for partially updating a Curriculum.
 *
 * <p>All fields are optional — only provided fields are updated.
 * {@code null} means "do not change this field".
 *
 * @param name        New name (null = unchanged; must not be blank if provided)
 * @param code        New code (null = unchanged)
 * @param description New description (null = unchanged)
 * @param sortOrder   New sort order (null = unchanged)
 */
public record CurriculumPatchRequest(
        @Size(min = 1, max = 255) String name,
        @Size(max = 50) String code,
        String description,
        @PositiveOrZero Integer sortOrder
) {}
