package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Entity affected by the event")
public record TargetDto(
    @Schema(description = "Entity type (USER, ROLE, etc.)") String type,
    @Schema(description = "Technical identifier", nullable = true) String id,
    @Schema(description = "Stable business identifier (e.g. ADMINISTRATOR, jdoe)", nullable = true) String code,
    @Schema(description = "Human-readable entity name at the moment of event", nullable = true) String name
) {
}
