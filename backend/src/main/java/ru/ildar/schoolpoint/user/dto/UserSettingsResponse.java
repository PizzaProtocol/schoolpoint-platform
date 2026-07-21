package ru.ildar.schoolpoint.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import ru.ildar.schoolpoint.user.entity.UserSettingsEntity;

/**
 * User UI settings response.
 *
 * <p>Persisted in {@code user_settings} (1:1 with {@code users}, see V102).
 * Contains only UI preferences — profile fields ({@code displayName},
 * {@code email}, {@code avatarUrl}) are NOT included here; they live on
 * {@code UserResponse} from the profile endpoints.
 */
@Schema(description = "User UI preferences. Persisted in user_settings (1:1 with users).")
public record UserSettingsResponse(
        @Schema(description = "IETF language code", example = "ru", allowableValues = {"ru", "en"})
        String language,

        @Schema(description = "UI theme", example = "dark", allowableValues = {"light", "dark", "system"})
        String theme,

        @Schema(description = "IANA timezone identifier", example = "UTC")
        String timezone,

        @Schema(description = "Master switch for email notifications", example = "true")
        boolean emailNotificationsEnabled,

        @Schema(description = "Master switch for push/browser notifications", example = "false")
        boolean pushNotificationsEnabled
) {
    public static UserSettingsResponse fromEntity(UserSettingsEntity entity) {
        return new UserSettingsResponse(
                entity.getLanguage(),
                entity.getTheme(),
                entity.getTimezone(),
                entity.isEmailNotificationsEnabled(),
                entity.isPushNotificationsEnabled()
        );
    }
}
