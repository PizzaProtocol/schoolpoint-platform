package ru.ildar.schoolpoint.dictionary.gradelevel.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record GradeLevelCreateRequest(
    @NotBlank(message = "{validation.gradelevel.name.blank}")
    @Size(max = 200, message = "{validation.gradelevel.name.size}")
    String name,

    @Size(max = 1000, message = "{validation.gradelevel.description.size}")
    String description,

    @NotNull(message = "{validation.gradelevel.educationSystemId.null}")
    Long educationSystemId,

    @Min(value = 0, message = "{validation.gradelevel.sortOrder.min}")
    Integer sortOrder
) {}
