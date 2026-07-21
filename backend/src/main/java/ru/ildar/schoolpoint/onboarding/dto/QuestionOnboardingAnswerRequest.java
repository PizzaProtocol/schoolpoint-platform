package ru.ildar.schoolpoint.onboarding.dto;

import jakarta.validation.constraints.NotNull;

public record QuestionOnboardingAnswerRequest(
        @NotNull(message = "questionId is required")
        Long questionId,
        @NotNull(message = "answer is required")
        String answer
) {
}
