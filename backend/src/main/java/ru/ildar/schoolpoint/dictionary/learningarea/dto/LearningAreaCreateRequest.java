package ru.ildar.schoolpoint.dictionary.learningarea.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record LearningAreaCreateRequest(
    @NotBlank(message = "{validation.learningarea.name.blank}")
    @Size(max = 100, message = "{validation.learningarea.name.size}")
    String name,

    @Size(max = 255, message = "{validation.learningarea.description.size}")
    String description,

    @Size(max = 50, message = "{validation.learningarea.icon.size}")
    String icon,

    @Size(max = 20, message = "{validation.learningarea.color.size}")
    String color,

    @NotNull(message = "{validation.learningarea.sortOrder.null}")
    @Min(value = 0, message = "{validation.learningarea.sortOrder.min}")
    Integer sortOrder,

    @NotNull(message = "{validation.learningarea.educationSystemId.null}")
    @Positive(message = "{validation.learningarea.educationSystemId.positive}")
    Long educationSystemId
) {}