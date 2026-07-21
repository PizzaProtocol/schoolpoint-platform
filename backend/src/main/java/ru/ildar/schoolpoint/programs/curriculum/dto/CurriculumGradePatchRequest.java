package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.PositiveOrZero;

public record CurriculumGradePatchRequest(
        Long gradeLevelId,
        @PositiveOrZero Integer sortOrder
) {}
