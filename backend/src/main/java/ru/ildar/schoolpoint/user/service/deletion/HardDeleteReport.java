package ru.ildar.schoolpoint.user.service.deletion;

import java.util.List;

public record HardDeleteReport(
    Long userId,
    HardDeleteStatus status,
    List<HandlerResult> handlers,
    int totalRows
) {}
