package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record CurriculumTopicRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 50) String code,
        String description,
        @PositiveOrZero Integer sortOrder
) {}
