package ru.ildar.schoolpoint.programs.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record ProgramRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 50) String code,
        @Size(max = 5000) String description,
        @PositiveOrZero Integer sortOrder
) {}
