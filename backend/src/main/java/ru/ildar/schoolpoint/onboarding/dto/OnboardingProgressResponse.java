package ru.ildar.schoolpoint.onboarding.dto;

public record OnboardingProgressResponse(
        boolean completed,
        int solvedQuestions,
        int requiredQuestions
) {
    public static OnboardingProgressResponse inProgress(int requiredQuestions, int solvedQuestions) {
        return new OnboardingProgressResponse(false, solvedQuestions, requiredQuestions);
    }

    public static OnboardingProgressResponse completed(int requiredQuestions) {
        return new OnboardingProgressResponse(true, requiredQuestions, requiredQuestions);
    }
}
