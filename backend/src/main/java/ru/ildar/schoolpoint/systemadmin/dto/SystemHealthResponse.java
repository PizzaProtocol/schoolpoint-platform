package ru.ildar.schoolpoint.systemadmin.dto;

import ru.ildar.schoolpoint.systemadmin.model.SystemHealthStatus;

public record SystemHealthResponse(
    SystemHealthStatus status,
    long activeSystemAdmins,
    long requiredSystemAdmins,
    String message
) {
    private static final long REQUIRED = 2;

    public static SystemHealthResponse healthy(long active) {
        return new SystemHealthResponse(SystemHealthStatus.HEALTHY, active, REQUIRED,
            "System administrator redundancy requirements are satisfied.");
    }

    public static SystemHealthResponse warning(long active) {
        return new SystemHealthResponse(SystemHealthStatus.WARNING, active, REQUIRED,
            "Only one active System Administrator exists. Create another System Administrator immediately.");
    }

    public static SystemHealthResponse critical() {
        return new SystemHealthResponse(SystemHealthStatus.CRITICAL, 0, REQUIRED,
            "No active System Administrators found. Recovery mode is active.");
    }
}
