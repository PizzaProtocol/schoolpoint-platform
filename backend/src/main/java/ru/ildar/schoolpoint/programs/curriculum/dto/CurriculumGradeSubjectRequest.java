package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

public record CurriculumGradeSubjectRequest(
        @NotNull Long curriculumGradeId,
        @NotNull Long subjectId,
        @PositiveOrZero Integer sortOrder
) {}
