package ru.ildar.schoolpoint.onboarding.strategy;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.onboarding.service.OnboardingCompletionService;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.progression.service.StudentProgressionService;
import ru.ildar.schoolpoint.question.strategy.QuestionProgressionStrategy;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class OnboardingProgressionStrategy implements QuestionProgressionStrategy {

    private final StudentProgressionService studentProgressionService;
    private final OnboardingCompletionService onboardingCompletionService;

    @Override
    public ProgressionResult applyProgression(
            StudentProfileEntity studentProfile,
            int rawPoints,
            Instant timestamp,
            UUID interactionId
    ) {
        ProgressionResult questionResult = studentProgressionService.applyQuestionProgression(studentProfile, rawPoints, timestamp);
        ProgressionResult completionResult = studentProgressionService.applyOnboardingCompletionRewards(studentProfile, timestamp);
        ProgressionResult merged = questionResult.merge(completionResult);

        if (studentProfile.isOnboardingCompleted()) {
            log.info("[interactionId: {}] Student {} completed onboarding", interactionId, studentProfile.getUserId());
        }

        return merged;
    }
}
