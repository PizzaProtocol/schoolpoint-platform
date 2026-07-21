package ru.ildar.schoolpoint.onboarding.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.onboarding.dto.OnboardingAnswerResponse;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;

import java.util.Optional;

@Component
public class OnboardingResponseMapper {

    public OnboardingAnswerResponse toAnswerResponse(
            int earnedPoints,
            long totalXp,
            int currentLevel,
            boolean onboardingCompleted,
            boolean nextQuestionAvailable,
            Optional<ProgressionResult> progressionResult
    ) {
        return progressionResult.map(pr -> new OnboardingAnswerResponse(
                earnedPoints,
                totalXp,
                currentLevel,
                pr.levelUp(),
                onboardingCompleted,
                nextQuestionAvailable,
                pr.unlockedAchievements().stream()
                        .map(a -> new OnboardingAnswerResponse.AchievementUnlockedEvent(a.title(), a.description()))
                        .toList(),
                pr.unlockedTitles().stream()
                        .map(t -> new OnboardingAnswerResponse.TitleUnlockedEvent(t.title(), t.description()))
                        .toList()
        )).orElseGet(() -> new OnboardingAnswerResponse(
                earnedPoints,
                totalXp,
                currentLevel,
                false,
                onboardingCompleted,
                nextQuestionAvailable,
                java.util.Collections.emptyList(),
                java.util.Collections.emptyList()
        ));
    }
}
