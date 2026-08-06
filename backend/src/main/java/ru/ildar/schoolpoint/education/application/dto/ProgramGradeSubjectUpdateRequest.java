package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.PositiveOrZero;

public record ProgramGradeSubjectUpdateRequest(
    @PositiveOrZero(message = "Sort order must be non-negative")
    Integer sortOrder,

    Boolean active
) {}
