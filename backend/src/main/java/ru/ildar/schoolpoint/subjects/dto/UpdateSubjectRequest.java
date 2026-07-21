package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import ru.ildar.schoolpoint.subjects.validation.ValidSubjectName;

public record UpdateSubjectRequest(
    @ValidSubjectName
    String name,

    @NotNull(message = "{validation.subject.typeId.null}")
    @Positive(message = "{validation.subject.typeId.positive}")
    Long typeId,

    @Positive(message = "{validation.subject.learningAreaId.positive}")
    Long learningAreaId,

    @NotNull(message = "{validation.subject.sortOrder.null}")
    @Positive(message = "{validation.subject.sortOrder.positive}")
    Integer sortOrder,

    @NotNull(message = "{validation.subject.active.null}")
    Boolean isActive
) {}
