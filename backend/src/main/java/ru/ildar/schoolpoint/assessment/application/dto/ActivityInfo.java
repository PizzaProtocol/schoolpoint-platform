package ru.ildar.schoolpoint.assessment.application.dto;

public record ActivityInfo(
        Long id,
        String code,
        String title,
        String activityType,
        String status
) {
}
