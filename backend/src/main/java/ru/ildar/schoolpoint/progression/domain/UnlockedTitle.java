package ru.ildar.schoolpoint.progression.domain;

import java.time.Instant;

public record UnlockedTitle(
        String code,
        String title,
        String description,
        Instant unlockedAt
) {
    public static UnlockedTitle of(String code, String title, String description, Instant unlockedAt) {
        return new UnlockedTitle(code, title, description, unlockedAt);
    }
}
