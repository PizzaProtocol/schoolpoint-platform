package ru.ildar.schoolpoint.education.application.approval;

public record ProgramPayload(
        Long educationSystemId,
        String title,
        String code,
        String description,
        String goals
) {
}
