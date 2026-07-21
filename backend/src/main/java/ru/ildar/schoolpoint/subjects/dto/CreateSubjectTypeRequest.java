package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateSubjectTypeRequest(
    @NotBlank(message = "{validation.subjecttype.name.blank}")
    String name,

    @NotNull(message = "{validation.subjecttype.sortOrder.null}")
    @Min(0)
    Integer sortOrder,

    Boolean isActive
) {}
