package ru.ildar.schoolpoint.admin.dto;

public record RecoveryHistoryStatsResponse(
        long todayTempPasswords,
        long todayResetLinks,
        long todayUnlocks,
        long totalLast30Days,
        long successLast30Days,
        long failedLast30Days
) {
}
