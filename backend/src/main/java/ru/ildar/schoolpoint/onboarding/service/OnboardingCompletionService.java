package ru.ildar.schoolpoint.onboarding.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.onboarding.config.OnboardingProperties;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.progression.domain.XpGainResult;
import ru.ildar.schoolpoint.progression.service.RewardUnlockService;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;
import ru.ildar.schoolpoint.question.repository.StudentQuestionAttemptRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.service.XpService;

import java.time.Clock;
import java.time.Instant;

@Slf4j
@Service
@RequiredArgsConstructor
public class OnboardingCompletionService {

    private final OnboardingProperties onboardingProperties;
    private final StudentQuestionAttemptRepository attemptRepository;
    private final XpService xpService;
    private final RewardUnlockService rewardUnlockService;
    private final Clock clock;

    /**
     * Atomically completes onboarding if eligible.
     * <p>
     * This method performs the following in order to prevent race conditions:
     * 1. Check eligibility (not already completed + threshold met)
     * 2. MARK AS COMPLETED (atomic operation to prevent duplicate completion)
     * 3. Apply rewards (XP + achievements + titles)
     * <p>
     * Marking completion BEFORE reward application ensures that concurrent requests
     * cannot both pass eligibility check and duplicate rewards.
     *
     * @param studentProfile Student profile to complete onboarding for
     * @param timestamp Consistent timestamp for the entire completion event
     * @return ProgressionResult with rewards, or empty if not eligible
     */
    public ProgressionResult completeOnboardingIfEligible(StudentProfileEntity studentProfile, Instant timestamp) {
        if (studentProfile.isOnboardingCompleted()) {
            return ProgressionResult.empty(studentProfile.getTotalXp(), studentProfile.getLevel(), timestamp);
        }

        long solvedCount = attemptRepository.countDistinctCorrectByStudentProfileIdAndFlowType(
                studentProfile.getId(), QuestionFlowType.ONBOARDING);

        if (solvedCount < onboardingProperties.completionThreshold()) {
            return ProgressionResult.empty(studentProfile.getTotalXp(), studentProfile.getLevel(), timestamp);
        }

        studentProfile.completeOnboarding(onboardingProperties.bonusXp(), timestamp);
        log.info("Marked onboarding as completed for student {}", studentProfile.getId());

        int previousXp = studentProfile.getTotalXp();
        int bonusXp = onboardingProperties.bonusXp();
        XpGainResult xpResult = xpService.addXp(studentProfile, bonusXp);
        int newXp = studentProfile.getTotalXp();

        RewardUnlockService.RewardUnlockResult rewards = rewardUnlockService.unlockRewards(
                studentProfile,
                onboardingProperties.achievementCode(),
                onboardingProperties.titleCode(),
                timestamp
        );

        log.info("Onboarding completion rewards applied for student {}. Bonus XP: {}", 
                studentProfile.getId(), bonusXp);

        return ProgressionResult.onboardingCompletion(
                previousXp,
                newXp,
                xpResult.xpEarned(),
                xpResult.previousLevel(),
                xpResult.currentLevel(),
                xpResult.levelUp(),
                rewards.achievements(),
                rewards.titles(),
                timestamp
        );
    }

    /**
     * Atomically completes onboarding if eligible using current time.
     * Convenience method that generates timestamp internally.
     *
     * @param studentProfile Student profile to complete onboarding for
     * @return ProgressionResult with rewards, or empty if not eligible
     */
    public ProgressionResult completeOnboardingIfEligible(StudentProfileEntity studentProfile) {
        Instant timestamp = clock.instant();
        return completeOnboardingIfEligible(studentProfile, timestamp);
    }
}
