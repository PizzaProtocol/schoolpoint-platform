package ru.ildar.schoolpoint.education.application.dto.pdf;

import io.swagger.v3.oas.annotations.media.Schema;
import ru.ildar.schoolpoint.education.domain.document.PdfFieldGeometry;
import java.util.UUID;

/**
 * Immutable DTO for a single field rectangle of a PDF exercise document.
 * Coordinates are PDF points (Double precision).
 * <p>
 * {@code id} contract: the client-supplied {@code id} is preserved only for records that
 * already belong to the target document and are updated in place. If {@code id} is
 * {@code null}, a new record is created with a server-generated UUID. If {@code id} is
 * non-null but not found in this document (foreign or stale), the request is rejected
 * with {@code BUSINESS_CONFLICT} (HTTP 409) — ID-hijacking protection.
 * <p>
 * {@code clientKey} is an optional transport-only correlation key echoed back for newly
 * created fields; it is never persisted. Clients use it to reconcile temporary local IDs
 * with server-generated UUIDs after {@code replaceFields}.
 * <p>
 * Geometry validation on the server is strict: finite coordinates, positive width/height,
 * rect inside page bounds. For PDF documents bounds use stored per-page pageGeometry
 * (CropBox in unrotated user-space) when present; legacy rows without geometry fall back
 * to A4 595×842 pt. IMAGE documents use image pixel bounds.
 */
@Schema(description = "PDF exercise field rect in PDF points (bottom-left origin). Server validates finite "
        + "coordinates, positive width/height and page/CropBox bounds. For PDF documents bounds use stored "
        + "pageGeometry; legacy rows fall back to A4 595x842 pt.")
public record PdfExerciseFieldDto(
        @Schema(description = "Field identifier. If non-null and matches an existing field of this document, the field is "
                + "updated in place and its ID is preserved. If null, a new field is created with a server-generated UUID. "
                + "If non-null but not found in this document (foreign or stale), a 409 Conflict is returned.",
                example = "11111111-1111-1111-1111-111111111111")
        UUID id,
        @Schema(description = "Canonical 0-based source PDF page index (must be included in sourcePageIndices).")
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
        @Schema(description = "JSON array of string correct answers, e.g. [\"a\",\"b\"]; null/blank means "
                + "not evaluated.")
        String correctAnswers,
        Boolean caseSensitive,
        Boolean exactMatch,
        @Schema(description = "Optional transport-only correlation key for new fields (id == null). "
                + "Echoed back in the response; never persisted.", nullable = true)
        String clientKey
) implements PdfFieldGeometry {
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
            String textColor,
            String correctAnswers,
            Boolean caseSensitive,
            Boolean exactMatch) {
        this(id, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly, value, fontSize, textColor, correctAnswers, caseSensitive, exactMatch, null);
    }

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
        this(id, pageIndex, sortOrder, x, y, width, height, fieldType, name, required, readOnly, value, fontSize, textColor, null, false, false, null);
    }
}
