package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

public record CreateOptionRequest(
        @NotBlank String text,
        boolean correct,
        @Positive int orderNumber
) {
}
