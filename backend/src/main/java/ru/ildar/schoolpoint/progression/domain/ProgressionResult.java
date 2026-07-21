package ru.ildar.schoolpoint.progression.domain;

import java.time.Instant;
import java.util.List;

public record ProgressionResult(
        int previousXp,
        int newXp,
        int xpEarned,
        int levelBefore,
        int levelAfter,
        boolean levelUp,
        List<UnlockedAchievement> unlockedAchievements,
        List<UnlockedTitle> unlockedTitles,
        boolean onboardingCompleted,
        Instant timestamp
) {
    public ProgressionResult {
        if (levelAfter < levelBefore) {
            throw new IllegalArgumentException(
                    String.format("Invalid progression state: levelAfter (%d) < levelBefore (%d)", 
                            levelAfter, levelBefore));
        }
        
        if (levelUp && levelAfter <= levelBefore) {
            throw new IllegalArgumentException(
                    String.format("Invalid progression state: levelUp=true but levelAfter (%d) <= levelBefore (%d)", 
                            levelAfter, levelBefore));
        }
        
        if (!levelUp && levelAfter > levelBefore) {
            throw new IllegalArgumentException(
                    String.format("Invalid progression state: levelUp=false but levelAfter (%d) > levelBefore (%d)", 
                            levelAfter, levelBefore));
        }
        
        if (xpEarned < 0) {
            throw new IllegalArgumentException(
                    String.format("Invalid progression state: xpEarned (%d) < 0", xpEarned));
        }
        
        unlockedAchievements = List.copyOf(unlockedAchievements);
        unlockedTitles = List.copyOf(unlockedTitles);
    }
    public static ProgressionResult empty(int currentXp, int currentLevel, Instant timestamp) {
        return new ProgressionResult(
                currentXp,
                currentXp,
                0,
                currentLevel,
                currentLevel,
                false,
                List.of(),
                List.of(),
                false,
                timestamp
        );
    }

    public boolean isEmpty() {
        return xpEarned == 0 
                && !levelUp 
                && unlockedAchievements.isEmpty() 
                && unlockedTitles.isEmpty() 
                && !onboardingCompleted;
    }

    public static ProgressionResult xpOnly(int previousXp, int newXp, int xpEarned, int levelBefore, int levelAfter, boolean levelUp, Instant timestamp) {
        return new ProgressionResult(
                previousXp,
                newXp,
                xpEarned,
                levelBefore,
                levelAfter,
                levelUp,
                List.of(),
                List.of(),
                false,
                timestamp
        );
    }

    public static ProgressionResult withUnlocks(
            int previousXp,
            int newXp,
            int xpEarned,
            int levelBefore,
            int levelAfter,
            boolean levelUp,
            List<UnlockedAchievement> unlockedAchievements,
            List<UnlockedTitle> unlockedTitles,
            Instant timestamp
    ) {
        return new ProgressionResult(
                previousXp,
                newXp,
                xpEarned,
                levelBefore,
                levelAfter,
                levelUp,
                List.copyOf(unlockedAchievements),
                List.copyOf(unlockedTitles),
                false,
                timestamp
        );
    }

    public static ProgressionResult onboardingCompletion(
            int previousXp,
            int newXp,
            int xpEarned,
            int levelBefore,
            int levelAfter,
            boolean levelUp,
            List<UnlockedAchievement> unlockedAchievements,
            List<UnlockedTitle> unlockedTitles,
            Instant timestamp
    ) {
        return new ProgressionResult(
                previousXp,
                newXp,
                xpEarned,
                levelBefore,
                levelAfter,
                levelUp,
                List.copyOf(unlockedAchievements),
                List.copyOf(unlockedTitles),
                true,
                timestamp
        );
    }

    public ProgressionResult merge(ProgressionResult other) {
        if (other == null) {
            return this;
        }

        if (this.isEmpty()) {
            return other;
        }
        
        if (other.isEmpty()) {
            return this;
        }

        if (this.levelAfter != other.levelBefore) {
            throw new IllegalStateException(
                    String.format("Cannot merge progression results: this.levelAfter=%d != other.levelBefore=%d",
                            this.levelAfter, other.levelBefore)
            );
        }

        int mergedPreviousXp = this.previousXp;
        int mergedNewXp = other.newXp;
        int mergedXpEarned = this.xpEarned + other.xpEarned;
        int mergedLevelBefore = this.levelBefore;
        int mergedLevelAfter = other.levelAfter;
        boolean mergedLevelUp = mergedLevelAfter > mergedLevelBefore;

        java.util.Map<String, UnlockedAchievement> achievementsByCode = new java.util.LinkedHashMap<>();
        this.unlockedAchievements.forEach(a -> achievementsByCode.put(a.code(), a));
        other.unlockedAchievements.forEach(a -> achievementsByCode.putIfAbsent(a.code(), a));
        List<UnlockedAchievement> mergedAchievements = List.copyOf(achievementsByCode.values());

        java.util.Map<String, UnlockedTitle> titlesByCode = new java.util.LinkedHashMap<>();
        this.unlockedTitles.forEach(t -> titlesByCode.put(t.code(), t));
        other.unlockedTitles.forEach(t -> titlesByCode.putIfAbsent(t.code(), t));
        List<UnlockedTitle> mergedTitles = List.copyOf(titlesByCode.values());

        boolean mergedOnboardingCompleted = this.onboardingCompleted || other.onboardingCompleted;

        Instant mergedTimestamp = this.timestamp.isAfter(other.timestamp)
                ? this.timestamp
                : other.timestamp;

        return new ProgressionResult(
                mergedPreviousXp,
                mergedNewXp,
                mergedXpEarned,
                mergedLevelBefore,
                mergedLevelAfter,
                mergedLevelUp,
                mergedAchievements,
                mergedTitles,
                mergedOnboardingCompleted,
                mergedTimestamp
        );
    }
}
