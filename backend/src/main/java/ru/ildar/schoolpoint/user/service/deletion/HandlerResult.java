package ru.ildar.schoolpoint.user.service.deletion;

import java.time.Duration;

public record HandlerResult(
    String handler,
    int deletedRows,
    Duration executionTime
) {}
