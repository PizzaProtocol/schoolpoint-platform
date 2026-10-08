package ru.ildar.schoolpoint.education.application.dto.pdf;

import java.util.UUID;

/**
 * Student-safe view of a single field rectangle.
 *
 * <p>Unlike {@link PdfExerciseFieldDto}, this DTO never carries
 * {@code correctAnswers} or the authoring {@code value} prefill, so reference
 * answers cannot leak to students through the solve endpoints.
 */
public record StudentPdfExerciseFieldDto(
        UUID id,
        int pageIndex,
        int sortOrder,
        double x,
        double y,
        double width,
        double height,
        String fieldType,
        String name,
        boolean required,
        boolean readOnly,
        Integer fontSize,
        String textColor
) {
}
