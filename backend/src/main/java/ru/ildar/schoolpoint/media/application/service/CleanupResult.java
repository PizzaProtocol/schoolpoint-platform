package ru.ildar.schoolpoint.media.application.service;

public record CleanupResult(
    int pdfExercisesCleaned,
    int audioExercisesCleaned,
    int draftLessonsCleaned
) {}
