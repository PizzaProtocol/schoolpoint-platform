package ru.ildar.schoolpoint.preference.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import ru.ildar.schoolpoint.preference.enumeration.AccentColor;
import ru.ildar.schoolpoint.preference.enumeration.DateFormatType;
import ru.ildar.schoolpoint.preference.enumeration.LandingPage;
import ru.ildar.schoolpoint.preference.enumeration.Language;
import ru.ildar.schoolpoint.preference.enumeration.Theme;
import ru.ildar.schoolpoint.preference.enumeration.TimeFormatType;
import ru.ildar.schoolpoint.preference.enumeration.UiDensity;
import ru.ildar.schoolpoint.preference.validation.ValidTimezone;

/**
 * Request DTO for updating user preferences.
 *
 * <p>All enum fields use the domain enum types directly. Jackson deserializes
 * from the enum name (e.g. "EN", "LIGHT", "DD_MM_YYYY"). Invalid enum values
 * result in HTTP 400 automatically.
 */
@Schema(description = "Update user UI preferences request")
public record UpdateUserPreferenceRequest(
        @Schema(description = "UI language", example = "RU", allowableValues = {"RU", "EN", "HE", "DE", "FR", "ES"})
        Language language,

        @Schema(description = "UI theme", example = "DARK", allowableValues = {"LIGHT", "DARK", "SYSTEM"})
        Theme theme,

        @Schema(description = "Sidebar collapsed state", example = "true")
        boolean sidebarCollapsed,

        @Schema(description = "IANA timezone identifier", example = "Asia/Jerusalem")
        @ValidTimezone
        String timezone,

        @Schema(description = "Date format pattern", example = "DD_MM_YYYY", allowableValues = {"DD_MM_YYYY", "MM_DD_YYYY", "YYYY_MM_DD"})
        DateFormatType dateFormat,

        @Schema(description = "Time format type", example = "FORMAT_24H", allowableValues = {"FORMAT_12H", "FORMAT_24H"})
        @NotNull(message = "timeFormat must not be null")
        TimeFormatType timeFormat,

        @Schema(description = "UI density", example = "COMPACT", allowableValues = {"COMPACT", "COMFORTABLE", "SPACIOUS"})
        UiDensity uiDensity,

        @Schema(description = "Landing page route", example = "DASHBOARD", allowableValues = {"DASHBOARD", "USERS", "SCHEDULE", "JOURNAL"})
        LandingPage landingPage,

        @Schema(description = "Accent color", example = "BLUE", allowableValues = {"GREEN", "BLUE", "ORANGE", "PURPLE", "PINK", "RED"})
        @NotNull(message = "accentColor must not be null")
        AccentColor accentColor,

        @Schema(description = "Optimistic locking version", example = "3")
        @NotNull(message = "version must not be null")
        Long version,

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
}
