package ru.ildar.schoolpoint.dictionary.learningarea.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Learning area statistics")
public record LearningAreaStatisticsResponse(
    @Schema(description = "Total number of learning areas", example = "7")
    long totalLearningAreas,

    @Schema(description = "Number of active learning areas", example = "7")
    long activeLearningAreas,

    @Schema(description = "Number of inactive learning areas", example = "0")
    long inactiveLearningAreas,

    @Schema(description = "Total number of subjects across all learning areas", example = "42")
    long totalSubjects,

    @Schema(description = "Number of learning areas with no subjects attached", example = "2")
    long unusedLearningAreas
) {
}
