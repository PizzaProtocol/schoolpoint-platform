package ru.ildar.schoolpoint.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * Request body for {@code PATCH /api/v1/users/me/preferences} and
 * {@code PATCH /api/v1/admin/users/{userId}/preferences}.
 *
 * <p>Currently exposes a single required field — {@code defaultLessonsPerTopic}.
 * {@link Integer} is used (not {@code int}) so that a missing field
 * can be distinguished from {@code 0}; {@code null} and values
 * outside {@code [1, 50]} are rejected by Bean Validation, producing HTTP 400.
 */
@Schema(description = "Partial update request for user lesson preferences")
public record UpdatePreferencesRequest(
        @Schema(description = "Default number of lessons per topic (1-50)", example = "12")
        @NotNull(message = "defaultLessonsPerTopic must not be null")
        @Min(value = 1, message = "defaultLessonsPerTopic must be at least 1")
        @Max(value = 50, message = "defaultLessonsPerTopic must be at most 50")
        Integer defaultLessonsPerTopic
) {
}
