package ru.ildar.schoolpoint.dictionary.educationsystem.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Aggregated statistics for an education system")
public record EducationSystemStats(
    @Schema(description = "Number of learning areas", example = "8")
    int learningAreas,

    @Schema(description = "Number of subjects", example = "14")
    int subjects,

    @Schema(description = "Number of education programs", example = "3")
    int programs,

    @Schema(description = "Number of schools using this system", example = "12")
    int schoolsCount,

    @Schema(description = "Number of school classes with system override", example = "5")
    int classesWithOverride
) {
    public static final EducationSystemStats EMPTY = new EducationSystemStats(0, 0, 0, 0, 0);
}
