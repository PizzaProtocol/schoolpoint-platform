package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import ru.ildar.schoolpoint.subjects.validation.ValidSubjectName;

public record CreateSubjectRequest(
    @ValidSubjectName
    String name,

    @NotNull(message = "{validation.subject.typeId.null}")
    @Positive(message = "{validation.subject.typeId.positive}")
    Long typeId,

    @Positive(message = "{validation.subject.learningAreaId.positive}")
    Long learningAreaId,

    @Positive(message = "{validation.subject.sortOrder.positive}")
    Integer sortOrder
) {}
