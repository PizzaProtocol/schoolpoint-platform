package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;
import java.util.UUID;

public record BulkOperationRequest(
        @NotEmpty List<UUID> ids
) {
}
