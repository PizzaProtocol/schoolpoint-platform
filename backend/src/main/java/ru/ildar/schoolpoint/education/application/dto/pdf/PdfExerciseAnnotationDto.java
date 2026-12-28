package ru.ildar.schoolpoint.education.application.dto.pdf;

import io.swagger.v3.oas.annotations.media.Schema;
import ru.ildar.schoolpoint.education.domain.document.PdfAnnotationGeometry;
import java.util.UUID;

/**
 * Immutable DTO for a single PDF annotation (PENCIL/BRUSH/HIGHLIGHT/TEXT_BOX).
 * Points/rects are serialized as JSON strings in the entity but exposed as typed JSON here via String (frontend parses).
 * For simplicity we expose points as JSON string; service handles serialization.
 * TEXT_BOX carries content in textContent and size in fontSize (pt); position is points[0].
 * <p>
 * {@code id} contract: the client-supplied {@code id} is preserved only for records that
 * already belong to the target document and are updated in place. If {@code id} is
 * {@code null}, a new annotation is created with a server-generated UUID. A non-null
 * id not found in this document (foreign or stale) is rejected with
 * {@code BUSINESS_CONFLICT} (HTTP 409) — ID-hijacking protection.
 * <p>
 * {@code clientKey} is an optional transport-only correlation key echoed back for newly
 * created annotations; it is never persisted.
 * <p>
 * Geometry/type validation on the server is strict: PENCIL/BRUSH require at least 2
 * finite points (width, if provided, must be positive); HIGHLIGHT requires at least 1
 * valid rect; TEXT_BOX requires points, non-blank textContent and positive fontSize.
 * For PDF documents bounds use stored per-page pageGeometry (CropBox in unrotated
 * user-space) when present; legacy rows without geometry fall back to A4 595x842 pt.
 */
@Schema(description = "PDF annotation. Server enforces finite geometry and page bounds; PENCIL/BRUSH require "
        + "at least 2 points, HIGHLIGHT at least 1 rect, TEXT_BOX requires points, textContent and fontSize. "
        + "For PDF documents page bounds use stored per-page pageGeometry (CropBox in unrotated "
        + "user-space) when present; legacy rows fall back to A4 595x842 pt. IMAGE documents use image pixel bounds.")
public record PdfExerciseAnnotationDto(
        @Schema(description = "Annotation identifier. If non-null and matches an existing annotation of this document, the "
                + "annotation is updated in place and its ID is preserved. If null, a new annotation is created with a "
                + "server-generated UUID. If non-null but not found in this document (foreign or stale), a 409 Conflict "
                + "is returned.",
                example = "11111111-1111-1111-1111-111111111111")
        UUID id,
        @Schema(description = "Canonical 0-based source PDF page index (must be included in sourcePageIndices).")
        int pageIndex,
        int sortOrder,
        String type,
        String color,
        double opacity,
        Double width,
        String points,
        String rects,
        String textContent,
        Double fontSize,
        @Schema(description = "Optional transport-only correlation key for new annotations (id == null). "
                + "Echoed back in the response; never persisted.", nullable = true)
        String clientKey
) implements PdfAnnotationGeometry {
    public PdfExerciseAnnotationDto(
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
            Double fontSize) {
        this(id, pageIndex, sortOrder, type, color, opacity, width, points, rects, textContent, fontSize, null);
    }
}
