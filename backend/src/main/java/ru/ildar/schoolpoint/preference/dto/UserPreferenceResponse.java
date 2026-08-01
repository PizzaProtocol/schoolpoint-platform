package ru.ildar.schoolpoint.preference.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.preference.entity.UserPreferenceEntity;
import ru.ildar.schoolpoint.preference.enumeration.AccentColor;
import ru.ildar.schoolpoint.preference.enumeration.DateFormatType;
import ru.ildar.schoolpoint.preference.enumeration.LandingPage;
import ru.ildar.schoolpoint.preference.enumeration.Language;
import ru.ildar.schoolpoint.preference.enumeration.Theme;
import ru.ildar.schoolpoint.preference.enumeration.TimeFormatType;
import ru.ildar.schoolpoint.preference.enumeration.UiDensity;

/**
 * Response DTO for user preferences.
 *
 * <p>Uses enum types directly. Jackson serializes enums as their names
 * (e.g. "EN", "LIGHT", "DD_MM_YYYY"), matching the request contract.
 */
@Schema(description = "User UI preferences response")
public record UserPreferenceResponse(
        @Schema(description = "UI language", example = "RU", allowableValues = {"RU", "EN", "HE", "DE", "FR", "ES"})
        Language language,

        @Schema(description = "UI theme", example = "DARK", allowableValues = {"LIGHT", "DARK", "SYSTEM"})
        Theme theme,

        @Schema(description = "Sidebar collapsed state", example = "true")
        boolean sidebarCollapsed,

        @Schema(description = "IANA timezone identifier", example = "Asia/Jerusalem")
        String timezone,

        @Schema(description = "Date format pattern", example = "DD_MM_YYYY", allowableValues = {"DD_MM_YYYY", "MM_DD_YYYY", "YYYY_MM_DD"})
        DateFormatType dateFormat,

        @Schema(description = "Time format type", example = "FORMAT_24H", allowableValues = {"FORMAT_12H", "FORMAT_24H"})
        TimeFormatType timeFormat,

        @Schema(description = "UI density", example = "COMPACT", allowableValues = {"COMPACT", "COMFORTABLE", "SPACIOUS"})
        UiDensity uiDensity,

        @Schema(description = "Landing page route", example = "DASHBOARD", allowableValues = {"DASHBOARD", "USERS", "SCHEDULE", "JOURNAL"})
        LandingPage landingPage,

        @Schema(description = "Accent color", example = "PURPLE", allowableValues = {"GREEN", "BLUE", "ORANGE", "PURPLE", "PINK", "RED"})
        AccentColor accentColor,

        @Schema(description = "Optimistic locking version", example = "3")
        long version,

        @Schema(description = "Selected education system id")
        Long selectedEducationSystemId,

        @Schema(description = "Selected education system name")
        String selectedEducationSystemName,

        @Schema(description = "Selected academic program id")
        Long selectedProgramId,

        @Schema(description = "Selected academic program name")
        String selectedProgramName,

        @Schema(description = "Selected academic subject id")
        Long selectedSubjectId,

        @Schema(description = "Selected academic subject name")
        String selectedSubjectName,

        @Schema(description = "Selected academic grade id")
        Long selectedGradeId,

        @Schema(description = "Selected academic grade name")
        String selectedGradeName
) {
    public static UserPreferenceResponse fromEntity(UserPreferenceEntity entity) {
        return fromEntity(entity, null);
    }

    public static UserPreferenceResponse fromEntity(UserPreferenceEntity entity, EducationSystemEntity educationSystem) {
        return new UserPreferenceResponse(
                entity.getLanguage(),
                entity.getTheme(),
                entity.isSidebarCollapsed(),
                entity.getTimezone(),
                entity.getDateFormat(),
                entity.getTimeFormat(),
                entity.getUiDensity(),
                entity.getLandingPage(),
                entity.getAccentColor(),
                entity.getVersion(),
                educationSystem != null ? educationSystem.getId() : null,
                educationSystem != null ? educationSystem.getName() : null,
                entity.getSelectedProgramId(),
                entity.getSelectedProgramName(),
                entity.getSelectedSubjectId(),
                entity.getSelectedSubjectName(),
                entity.getSelectedGradeId(),
                entity.getSelectedGradeName()
        );
    }
}
