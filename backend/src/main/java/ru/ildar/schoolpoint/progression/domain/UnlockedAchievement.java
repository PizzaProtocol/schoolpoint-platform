package ru.ildar.schoolpoint.progression.domain;

import java.time.Instant;

public record UnlockedAchievement(
        String code,
        String title,
        String description,
        Instant unlockedAt
) {
    public static UnlockedAchievement of(String code, String title, String description, Instant unlockedAt) {
        return new UnlockedAchievement(code, title, description, unlockedAt);
    }
}
