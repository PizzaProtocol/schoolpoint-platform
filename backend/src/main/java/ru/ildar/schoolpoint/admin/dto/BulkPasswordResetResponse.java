package ru.ildar.schoolpoint.admin.dto;

import java.util.List;

public record BulkPasswordResetResponse(
        List<PasswordResetResult> results
) {
}
