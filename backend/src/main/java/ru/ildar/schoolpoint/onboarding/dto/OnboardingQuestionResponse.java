package ru.ildar.schoolpoint.onboarding.dto;

public record OnboardingQuestionResponse(
        Long questionId,
        String question,
        String subject,
        Integer points
) {
}
