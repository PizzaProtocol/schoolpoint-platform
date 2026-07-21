package ru.ildar.schoolpoint.progression.domain;

/**
 * Pure domain component for level calculation logic.
 * Extracted from entity to maintain DDD purity and avoid duplication.
 */
public final class LevelCalculator {

    private static final int XP_PER_LEVEL_UNIT = 100;

    private LevelCalculator() {
        // Utility class - prevent instantiation
    }

    /**
     * Calculates the level based on total XP.
     *
     * @param totalXp the total experience points
     * @return the calculated level (minimum 1)
     */
    public static int calculate(int totalXp) {
        if (totalXp < 0) {
            return 1;
        }

        int level = 1;
        while (getXpRequiredForLevel(level + 1) <= totalXp) {
            level++;
        }
        return level;
    }

    /**
     * Calculates the XP required to reach a specific level.
     *
     * @param level the target level
     * @return the XP required for that level
     */
    public static int getXpRequiredForLevel(int level) {
        if (level <= 1) {
            return 0;
        }

        return XP_PER_LEVEL_UNIT * (level - 1) * level / 2;
    }
}
