package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateSubjectActiveRequest(
    @NotNull(message = "{validation.subject.active.null}")
    Boolean active
) {}
