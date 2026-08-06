package ru.ildar.schoolpoint.education.application.dto;

/**
 * Результат копирования предметов из одного класса в другие.
 */
public record CopySubjectsResponse(
    int copiedCount,
    int skippedDuplicateCount
) {}
