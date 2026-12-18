package ru.ildar.schoolpoint.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Response DTO for the current user's lesson preferences.
 *
 * <p>Contains a single field — {@code defaultLessonsPerTopic} — read from the
 * authenticated user's {@link ru.ildar.schoolpoint.user.entity.UserEntity}.
 * The value is never {@code null}: the service falls back to
 * {@link ru.ildar.schoolpoint.user.service.UserSettingsService#DEFAULT_LESSONS_PER_TOPIC}
 * (5) when the stored value is {@code null}.
 */
@Schema(description = "User lesson preferences response")
public record UserPreferencesResponse(
        @Schema(description = "Default number of lessons per topic", example = "5")
        int defaultLessonsPerTopic
) {
    public static UserPreferencesResponse of(int defaultLessonsPerTopic) {
        return new UserPreferencesResponse(defaultLessonsPerTopic);
    }
}
