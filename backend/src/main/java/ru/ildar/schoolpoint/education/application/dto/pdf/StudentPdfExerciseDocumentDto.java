package ru.ildar.schoolpoint.education.application.dto.pdf;

import java.util.List;
import java.util.UUID;

/**
 * Student-safe view of a PDF/IMAGE exercise document for solving.
 *
 * <p>Carries document metadata plus student-safe fields. Authoring
 * annotations are intentionally excluded from the solve surface.
 */
public record StudentPdfExerciseDocumentDto(
        UUID id,
        Long exerciseId,
        int pageCount,
        List<Integer> sourcePageIndices,
        String title,
        String sourceType,
        Integer imageWidth,
        Integer imageHeight,
        List<StudentPdfExerciseFieldDto> fields
) {
}
