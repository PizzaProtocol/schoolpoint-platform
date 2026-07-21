package ru.ildar.schoolpoint.assessment.application.dto;

public record LessonInfo(
        Long id,
        String code,
        String title,
        String status
) {
}
