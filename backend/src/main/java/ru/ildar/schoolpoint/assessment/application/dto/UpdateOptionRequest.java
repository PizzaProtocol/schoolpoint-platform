package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

import java.util.UUID;

public record UpdateOptionRequest(
        UUID id,
        @NotBlank String text,
        boolean correct,
        @Positive int orderNumber
) {
}
