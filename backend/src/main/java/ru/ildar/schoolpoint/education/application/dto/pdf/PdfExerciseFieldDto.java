package ru.ildar.schoolpoint.education.application.dto.pdf;

import java.util.UUID;

/**
 * Immutable DTO for a single field rectangle of a PDF exercise document.
 * Coordinates are PDF points (Double precision).
 */
public record PdfExerciseFieldDto(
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
        String value,
        Integer fontSize,
        String textColor,
        String correctAnswers,
        Boolean caseSensitive,
        Boolean exactMatch
) {
    public PdfExerciseFieldDto(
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
            String value,
            Integer fontSize,
            String textColor) {
        this(id, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly, value, fontSize, textColor, null, false, false);
    }
}