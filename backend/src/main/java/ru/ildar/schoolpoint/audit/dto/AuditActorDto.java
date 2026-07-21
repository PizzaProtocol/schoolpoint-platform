package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Actor who performed the action")
public record AuditActorDto(
    @Schema(description = "User ID") Long id,
    @Schema(description = "Login at the moment of event", nullable = true) String username,
    @Schema(description = "Display name at the moment of event", nullable = true) String displayName,
    @Schema(description = "Granted roles at the moment of event", nullable = true) List<String> roles
) {
}
