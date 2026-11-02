package ru.ildar.schoolpoint.media.application.dto;

import jakarta.validation.constraints.NotBlank;

public record DeleteRequestDto(
        @NotBlank(message = "Reason is required")
        String reason,
        String details
) {}
