package ru.ildar.schoolpoint.admin.dto;

public record StaffStatsResponse(
    long totalStaff,
    long activeStaff,
    long blockedStaff,
    long assignedLast30Days,
    long systemAdmins,
    long administrators,
    long contentManagers,
    long passwordResetRequired
) {
}
