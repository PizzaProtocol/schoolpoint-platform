package ru.ildar.schoolpoint.course.dto;

import jakarta.validation.constraints.NotNull;

public record CourseRequest(
    @NotNull(message = "Subject ID is required")
    Long subjectId,

    @NotNull(message = "Scale ID is required")
    Long scaleId
) {
}
