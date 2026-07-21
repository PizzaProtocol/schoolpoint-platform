package ru.ildar.schoolpoint.subjects.dto;

import jakarta.validation.constraints.Positive;
import ru.ildar.schoolpoint.subjects.validation.ValidSubjectName;

public record PatchSubjectRequest(
    @ValidSubjectName
    String name,

    @Positive(message = "{validation.subject.typeId.positive}")
    Long typeId,

    @Positive(message = "{validation.subject.learningAreaId.positive}")
    Long learningAreaId,

    Boolean clearLearningArea,

    @Positive(message = "{validation.subject.sortOrder.positive}")
    Integer sortOrder,

    Boolean isActive
) {}
