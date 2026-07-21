package ru.ildar.schoolpoint.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Request body for {@code PUT /api/v1/users/me/settings}.
 *
 * <p>All fields are required — this is a full-replace endpoint. Use the
 * previously fetched {@link UserSettingsResponse} as a base and modify only
 * the fields you want to change.
 *
 * <p>Validation rules are enforced by Bean Validation; violations produce
 * HTTP 400 via the global exception handler.
 */
@Schema(description = "Full-replace request for user UI preferences. All fields are required.")
public record UpdateUserSettingsRequest(
        @Schema(description = "IETF language code", example = "ru", allowableValues = {"ru", "en"})
        @NotBlank(message = "language must not be blank")
        @Pattern(regexp = "^(ru|en)$", message = "language must be one of: ru, en")
        String language,

        @Schema(description = "UI theme", example = "dark", allowableValues = {"light", "dark", "system"})
        @NotBlank(message = "theme must not be blank")
        @Pattern(regexp = "^(light|dark|system)$", message = "theme must be one of: light, dark, system")
        String theme,

        @Schema(description = "IANA timezone identifier, non-blank, max 64 chars", example = "Europe/Moscow")
        @NotBlank(message = "timezone must not be blank")
        @Size(max = 64, message = "timezone must be at most 64 characters")
        String timezone,

        @Schema(description = "Master switch for email notifications")
        @NotNull(message = "emailNotificationsEnabled must not be null")
        Boolean emailNotificationsEnabled,

        @Schema(description = "Master switch for push/browser notifications")
        @NotNull(message = "pushNotificationsEnabled must not be null")
        Boolean pushNotificationsEnabled
) {
    public UpdateUserSettingsRequest {
        if (language != null) {
            language = language.trim();
        }
        if (theme != null) {
            theme = theme.trim();
        }
        if (timezone != null) {
            timezone = timezone.trim();
        }
    }
}
