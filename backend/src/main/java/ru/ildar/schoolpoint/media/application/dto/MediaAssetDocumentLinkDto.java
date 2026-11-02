package ru.ildar.schoolpoint.media.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Link from a physical MediaAsset to its logical document reference(s).
 * Used in the registry to show which exercise / lesson documents reference this file.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class MediaAssetDocumentLinkDto {

    // Type of logical document reference: PDF_EXERCISE, AUDIO_EXERCISE, LESSON_DOC
    private String documentType;

    // UUID for exercise documents; Long id for lesson_document
    private String referenceId;

    // Human-readable title / display name (from document entity if available)
    private String title;

    // Whether the document reference is active (not soft-deleted)
    private Boolean isActive;
}
