package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * Request body for creating or fully updating a Curriculum (program version).
 *
 * <p>When using {@code POST /api/v1/curricula}, {@code programId} is required in the body.
 * When using {@code POST /api/v1/programs/{programId}/curricula}, it is extracted from the URL.
 *
 * @param programId   Program ID (required for create via /api/v1/curricula)
 * @param name        Curriculum name (required, max 255 chars)
 * @param code        Short code (optional, max 50 chars)
 * @param description Free-text description (optional, unlimited length)
 * @param sortOrder   Display order (optional; auto-calculated if null)
 */
public record CurriculumRequest(
        @NotNull(message = "programId is required") Long programId,
        @NotBlank @Size(max = 255) String name,
        @Size(max = 50) String code,
        String description,
        @PositiveOrZero Integer sortOrder
) {}
