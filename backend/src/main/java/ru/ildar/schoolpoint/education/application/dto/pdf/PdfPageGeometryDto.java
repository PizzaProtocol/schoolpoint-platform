package ru.ildar.schoolpoint.education.application.dto.pdf;

/**
 * Per-source-page PDF geometry used for server-side validation of fields/annotations.
 * Coordinates are in unrotated PDF user space (points, bottom-left origin).
 * {@code rotation} is the normalized page /Rotate value in {0, 90, 180, 270}.
 */
public record PdfPageGeometryDto(
        int pageIndex,
        double widthPt,
        double heightPt,
        int rotation,
        double cropBoxX,
        double cropBoxY,
        double cropBoxWidth,
        double cropBoxHeight
) {
}
