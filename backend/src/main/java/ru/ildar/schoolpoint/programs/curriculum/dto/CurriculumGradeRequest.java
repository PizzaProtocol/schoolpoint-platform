package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record CurriculumGradeRequest(
        @NotNull Long curriculumId,
        @NotNull Long gradeLevelId,
        @PositiveOrZero Integer sortOrder
) {}
