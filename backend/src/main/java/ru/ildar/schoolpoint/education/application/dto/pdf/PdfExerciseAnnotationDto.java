package ru.ildar.schoolpoint.education.application.dto.pdf;

import java.util.UUID;

/**
 * Immutable DTO for a single PDF annotation (PENCIL/BRUSH/HIGHLIGHT/TEXT_BOX).
 * Points/rects are serialized as JSON strings in the entity but exposed as typed JSON here via String (frontend parses).
 * For simplicity we expose points as JSON string; service handles serialization.
 * TEXT_BOX carries content in textContent and size in fontSize (pt); position is points[0].
 */
public record PdfExerciseAnnotationDto(
        UUID id,
        int pageIndex,
        int sortOrder,
        String type,
        String color,
        double opacity,
        Double width,
        String points,
        String rects,
        String textContent,
        Double fontSize
) {
}
