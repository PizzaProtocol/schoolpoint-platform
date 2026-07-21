package ru.ildar.schoolpoint.onboarding.projection;

public interface OnboardingStatsProjection {
    boolean getStarted();
    long getSolvedCount();
    long getTotalAttempts();
    boolean getCompleted();
}
