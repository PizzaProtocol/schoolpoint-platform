package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.Positive;

public record PatchSubjectTypeRequest(
    String name,

    @Positive(message = "{validation.subjecttype.sortOrder.positive}")
    Integer sortOrder,

    Boolean isActive
) {}
