package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Activity count grouped by time period")
public record ActivityByTimeResponse(
    @Schema(description = "Time period label (hour or date)") String period,
    @Schema(description = "Event count") long count
) {
}
