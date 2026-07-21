package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Top active actor in audit events")
public record TopActorResponse(
    @Schema(description = "Actor user ID") Long actorId,
    @Schema(description = "Actor username") String actorUsername,
    @Schema(description = "Event count") long count
) {
}
