package ru.ildar.schoolpoint.education.application.dto.audio;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request to attach an existing {@code MediaAsset} as an Exercise audio document.
 * <p>
 * Unlike the multipart upload flow, no bytes are transferred: the document
 * references the asset by its opaque server-generated {@code storageKey}
 * (UUID). Authorization is enforced server-side — UUID knowledge alone grants
 * nothing (see {@code ExerciseAudioService.attachDocument}).
 * Duplicate references to the same asset are allowed (shared-asset semantics,
 * GC-protected while any reference is active).
 */
public record AttachExerciseAudioRequest(
        @NotBlank(message = "assetStorageKey must not be blank")
        String assetStorageKey,

        @Size(max = 255, message = "title must be at most 255 characters")
        String title
) {
}
