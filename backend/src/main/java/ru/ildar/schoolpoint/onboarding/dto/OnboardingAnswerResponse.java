package ru.ildar.schoolpoint.onboarding.dto;

import java.util.List;

public record OnboardingAnswerResponse(
        int xpEarned,
        long totalXp,
        int currentLevel,
        boolean levelUp,
        boolean onboardingCompleted,
        boolean nextQuestionAvailable,
        List<AchievementUnlockedEvent> achievementUnlocked,
        List<TitleUnlockedEvent> titleUnlocked
) {
    public record AchievementUnlockedEvent(
            String title,
            String description
    ) {}

    public record TitleUnlockedEvent(
            String title,
            String description
    ) {}
}
