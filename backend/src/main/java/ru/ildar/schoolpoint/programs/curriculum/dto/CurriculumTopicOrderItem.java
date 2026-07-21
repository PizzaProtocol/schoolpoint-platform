package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record CurriculumTopicOrderItem(
        @NotNull Long topicId,
        @PositiveOrZero int sortOrder
) {}
