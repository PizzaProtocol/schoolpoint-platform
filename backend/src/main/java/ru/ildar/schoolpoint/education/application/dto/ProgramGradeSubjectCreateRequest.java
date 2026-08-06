package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

public record ProgramGradeSubjectCreateRequest(
    @NotNull(message = "Program grade ID is required")
    @Positive(message = "Program grade ID must be positive")
    Long programGradeId,

    @NotNull(message = "Subject ID is required")
    @Positive(message = "Subject ID must be positive")
    Long subjectId,

    @PositiveOrZero(message = "Sort order must be non-negative")
    Integer sortOrder,

    Boolean active
) {}
