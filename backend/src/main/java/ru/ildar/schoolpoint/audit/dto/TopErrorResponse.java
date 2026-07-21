package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Top error reason in audit events")
public record TopErrorResponse(
    @Schema(description = "Error reason") String reason,
    @Schema(description = "Occurrence count") long count
) {
}
