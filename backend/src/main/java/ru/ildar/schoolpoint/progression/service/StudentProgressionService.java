package ru.ildar.schoolpoint.progression.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.onboarding.service.OnboardingCompletionService;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class StudentProgressionService {

    private final XpProgressionService xpProgressionService;
    private final OnboardingCompletionService onboardingCompletionService;

    public ProgressionResult applyQuestionProgression(StudentProfileEntity studentProfile, int earnedXp, Instant timestamp) {
        return xpProgressionService.applyXpGain(studentProfile, earnedXp, timestamp);
    }

    public ProgressionResult applyOnboardingCompletionRewards(StudentProfileEntity studentProfile, Instant timestamp) {
        return onboardingCompletionService.completeOnboardingIfEligible(studentProfile, timestamp);
    }
}
