package ru.ildar.schoolpoint.gamification.reward;

import java.time.LocalDateTime;

public record RewardAssignmentResult(
        String rewardCode,
        RewardType rewardType,
        boolean assigned,
        LocalDateTime assignedAt
) {
    public static RewardAssignmentResult notAssigned(String rewardCode, RewardType rewardType) {
        return new RewardAssignmentResult(rewardCode, rewardType, false, null);
    }

    public static RewardAssignmentResult assigned(String rewardCode, RewardType rewardType, LocalDateTime assignedAt) {
        return new RewardAssignmentResult(rewardCode, rewardType, true, assignedAt);
    }
}
