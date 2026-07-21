package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record UpdateSubjectTypeRequest(
    @NotBlank(message = "{validation.subjecttype.name.blank}")
    String name,

    @NotNull(message = "{validation.subjecttype.sortOrder.null}")
    @Positive(message = "{validation.subjecttype.sortOrder.positive}")
    Integer sortOrder,

    @NotNull
    Boolean isActive
) {}
