package ru.ildar.schoolpoint.dictionary.learningarea.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record PatchLearningAreaRequest(
    @Size(max = 100, message = "{validation.learningarea.name.size}")
    String name,

    @Size(max = 255, message = "{validation.learningarea.description.size}")
    String description,

    @Size(max = 50, message = "{validation.learningarea.icon.size}")
    String icon,

    @Size(max = 20, message = "{validation.learningarea.color.size}")
    String color,

    @Min(value = 0, message = "{validation.learningarea.sortOrder.min}")
    Integer sortOrder,

    Boolean isActive
) {}
