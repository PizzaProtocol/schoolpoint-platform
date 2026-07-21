package ru.ildar.schoolpoint.onboarding.dto;

public record OnboardingStateResponse(
        boolean started,
        boolean completed,
        int currentStep,
        int requiredSteps,
        long currentXp,
        int currentLevel,
        String currentTitle
) {
}
