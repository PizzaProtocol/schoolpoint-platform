package ru.ildar.schoolpoint.progression.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.achievement.service.AchievementUnlockService;
import ru.ildar.schoolpoint.progression.domain.UnlockedAchievement;
import ru.ildar.schoolpoint.progression.domain.UnlockedTitle;
import ru.ildar.schoolpoint.title.service.TitleUnlockService;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Service for unlocking rewards (achievements and titles).
 * <p>
 * This service uses a single timestamp parameter for all unlocks within
 * a progression event to ensure temporal consistency. The timestamp represents
 * the logical moment when the progression event occurred, not when individual
 * rewards were processed.
 * <p>
 * Design decision: All rewards in a single progression event share the same
 * timestamp to maintain deterministic progression semantics and simplify
 * event ordering.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RewardUnlockService {

    private final AchievementUnlockService achievementUnlockService;
    private final TitleUnlockService titleUnlockService;

    /**
     * Unlocks achievement and/or title rewards for a student.
     * <p>
     * All unlocks within this call use the same timestamp to represent
     * a single atomic progression event.
     *
     * @param studentProfile Student to unlock rewards for
     * @param achievementCode Achievement code to unlock, or null
     * @param titleCode Title code to unlock, or null
     * @param timestamp Logical timestamp of the progression event
     * @return Result containing unlocked achievements and titles
     */
    public RewardUnlockResult unlockRewards(
            StudentProfileEntity studentProfile,
            String achievementCode,
            String titleCode,
            Instant timestamp
    ) {
        List<UnlockedAchievement> achievements = new ArrayList<>();
        List<UnlockedTitle> titles = new ArrayList<>();

        if (achievementCode != null) {
            achievementUnlockService.unlock(studentProfile, achievementCode, timestamp)
                    .ifPresent(unlocked -> {
                        achievements.add(unlocked);
                        log.info("Student {} unlocked achievement: {}", 
                                studentProfile.getId(), unlocked.title());
                    });
        }

        if (titleCode != null) {
            titleUnlockService.unlock(studentProfile, titleCode, timestamp)
                    .ifPresent(unlocked -> {
                        titles.add(unlocked);
                        log.info("Student {} unlocked title: {}", 
                                studentProfile.getId(), unlocked.title());
                    });
        }

        return new RewardUnlockResult(achievements, titles);
    }

    public record RewardUnlockResult(
            List<UnlockedAchievement> achievements,
            List<UnlockedTitle> titles
    ) {}
}
