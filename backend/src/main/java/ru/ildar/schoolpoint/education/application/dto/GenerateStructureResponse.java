package ru.ildar.schoolpoint.education.application.dto;

/**
 * Результат массового создания структуры программы.
 * <p>
 * Примечание: поле {@code createdCurricula} устарело — Curriculum был удалён
 * из системы, поле всегда возвращает 0.
 */
public record GenerateStructureResponse(
    int createdGradeSubjects,
    int createdCurricula,
    int skippedExisting
) {}
