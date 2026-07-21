package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Aggregated audit event statistics")
public record AuditStatisticsResponse(
    @Schema(description = "Total event count") long total,
    @Schema(description = "Successful event count") long success,
    @Schema(description = "Failed event count") long failure,
    @Schema(description = "Warning event count") long warning,
    @Schema(description = "Authentication event count") long authentication
) {
}
