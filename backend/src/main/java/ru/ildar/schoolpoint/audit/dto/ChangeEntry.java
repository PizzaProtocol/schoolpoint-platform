package ru.ildar.schoolpoint.audit.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Single change entry in an audit event")
public record ChangeEntry(
    @Schema(description = "Type of change: ADD, REMOVE, or UPDATE") String type,
    @Schema(description = "Human-readable field label (e.g. 'Разрешение', 'Название', 'Статус')") String label,
    @Schema(description = "Value for ADD/REMOVE operations") String value,
    @Schema(description = "Previous value for UPDATE operations") String oldValue,
    @Schema(description = "New value for UPDATE operations") String newValue
) {
}
