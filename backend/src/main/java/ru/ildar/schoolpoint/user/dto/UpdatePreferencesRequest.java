package ru.ildar.schoolpoint.user.dto;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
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
 * Fractional values (e.g. {@code 7.5}) are rejected by Jackson via
 * {@link StrictIntegerDeserializer}.
 */
@Schema(description = "Partial update request for user lesson preferences")
public record UpdatePreferencesRequest(
        @Schema(description = "Default number of lessons per topic (1-50)", example = "12")
        @NotNull(message = "defaultLessonsPerTopic must be an integer between 1 and 50")
        @Min(value = 1, message = "defaultLessonsPerTopic must be an integer between 1 and 50")
        @Max(value = 50, message = "defaultLessonsPerTopic must be an integer between 1 and 50")
        @JsonDeserialize(using = StrictIntegerDeserializer.class)
        Integer defaultLessonsPerTopic
) {
}
