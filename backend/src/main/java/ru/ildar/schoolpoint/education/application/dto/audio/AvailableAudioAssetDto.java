package ru.ildar.schoolpoint.education.application.dto.audio;

/**
 * One attach candidate for the exercise-audio picker.
 * <p>
 * Only lesson-less {@code AUDIO} assets available to the caller (own uploads
 * or assets referenced by visible exercises). Metadata only — no bytes.
 * {@code alreadyAttached} marks assets already bound to the requesting
 * exercise (re-attach stays allowed by the model, the flag is UX-only).
 */
public record AvailableAudioAssetDto(
        String assetStorageKey,
        String title,
        Long sizeBytes,
        String mimeType,
        boolean alreadyAttached
) {
}
