package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Complete audit dashboard data")
public record AuditDashboardResponse(
    @Schema(description = "Aggregated statistics") AuditStatisticsResponse statistics,
    @Schema(description = "Most active actors") List<TopActorResponse> topActors,
    @Schema(description = "Most frequent error reasons") List<TopErrorResponse> topErrors,
    @Schema(description = "Activity by hour") List<ActivityByTimeResponse> activityByHour,
    @Schema(description = "Activity by day") List<ActivityByTimeResponse> activityByDay
) {
}
