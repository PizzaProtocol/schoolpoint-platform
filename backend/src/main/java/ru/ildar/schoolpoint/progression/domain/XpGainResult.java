package ru.ildar.schoolpoint.progression.domain;

public record XpGainResult(
        int previousLevel,
        int currentLevel,
        boolean levelUp,
        int xpEarned,
        long totalXp
) {
    public static XpGainResult of(int previousLevel, int currentLevel, int xpEarned, long totalXp) {
        return new XpGainResult(
                previousLevel,
                currentLevel,
                currentLevel > previousLevel,
                xpEarned,
                totalXp
        );
    }
}
