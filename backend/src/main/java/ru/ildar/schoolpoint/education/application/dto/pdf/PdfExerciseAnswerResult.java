package ru.ildar.schoolpoint.education.application.dto.pdf;

import java.util.Map;
import java.util.UUID;

/**
 * Result of checking a student's answers for an interactive exercise document.
 *
 * @param attemptId        server-generated attempt id (persisted with snapshot)
 * @param documentId       solved document
 * @param evaluationStatus EVALUATED when at least one field had a reference answer,
 *                         otherwise NOT_EVALUATED
 * @param fieldStatuses    verdict per field id
 * @param correct          true when every evaluable field is correct; null when NOT_EVALUATED
 * @param earnedPoints     round(maxPoints * correctCount / evaluableCount); null when NOT_EVALUATED
 * @param maxPoints        exercise basePoints, or evaluable field count as fallback
 */
public record PdfExerciseAnswerResult(
        UUID attemptId,
        UUID documentId,
        String evaluationStatus,
        Map<String, PdfFieldAnswerStatus> fieldStatuses,
        Boolean correct,
        Integer earnedPoints,
        int maxPoints
) {
}
