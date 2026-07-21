package ru.ildar.schoolpoint.assessment.application.dto;

public record BulkOperationResponse(
        int total,
        int success,
        int failed
) {
}
