package ru.ildar.schoolpoint.progression.domain;

import java.time.LocalDateTime;
import java.util.Map;

public record ProgressionEvent(
        ProgressionEventType type,
        LocalDateTime timestamp,
        Map<String, Object> data
) {
    public static ProgressionEvent xpGained(int amount, int totalXp) {
        return new ProgressionEvent(
                ProgressionEventType.XP_GAINED,
                LocalDateTime.now(),
                Map.of(
                        "amount", amount,
                        "totalXp", totalXp
                )
        );
    }

    public static ProgressionEvent levelUp(int from, int to) {
        return new ProgressionEvent(
                ProgressionEventType.LEVEL_UP,
                LocalDateTime.now(),
                Map.of(
                        "from", from,
                        "to", to
                )
        );
    }

    public static ProgressionEvent achievementUnlocked(String code, String title, String description) {
        return new ProgressionEvent(
                ProgressionEventType.ACHIEVEMENT_UNLOCKED,
                LocalDateTime.now(),
                Map.of(
                        "code", code,
                        "title", title,
                        "description", description
                )
        );
    }

    public static ProgressionEvent titleUnlocked(String code, String title, String description) {
        return new ProgressionEvent(
                ProgressionEventType.TITLE_UNLOCKED,
                LocalDateTime.now(),
                Map.of(
                        "code", code,
                        "title", title,
                        "description", description
                )
        );
    }

    public static ProgressionEvent onboardingCompleted(int bonusXp) {
        return new ProgressionEvent(
                ProgressionEventType.ONBOARDING_COMPLETED,
                LocalDateTime.now(),
                Map.of(
                        "bonusXp", bonusXp
                )
        );
    }
}
