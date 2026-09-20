package ru.ildar.schoolpoint.education.application.dto.pdf;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request to update only the display title of a PDF exercise document.
 * Does not affect MediaAsset, pageCount, fields or question linkage.
 */
public record UpdatePdfDocumentTitleRequest(
        @NotBlank(message = "title must not be blank")
        @Size(max = 255, message = "title must be at most 255 characters")
        String title
) {
}
