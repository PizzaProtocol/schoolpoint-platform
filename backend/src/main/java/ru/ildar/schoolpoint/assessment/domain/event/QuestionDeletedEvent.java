package ru.ildar.schoolpoint.assessment.domain.event;

import java.util.UUID;

/**
 * Published when a Question is soft-deleted.
 * Education module listens to soft-delete linked PdfExerciseDocuments.
 */
public record QuestionDeletedEvent(
        UUID questionId,
        Long exerciseId,
        Long deletedBy
) {}
