package ru.ildar.schoolpoint.onboarding.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record OnboardingAnswer(
    @NotBlank(message = "questionCode is required")
    @Size(max = 100, message = "questionCode must be at most 100 characters")
    String questionCode,

    @NotBlank(message = "selectedOption is required")
    @Size(max = 255, message = "selectedOption must be at most 255 characters")
    String selectedOption
) {}