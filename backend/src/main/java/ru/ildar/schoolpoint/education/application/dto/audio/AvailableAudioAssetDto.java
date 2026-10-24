package ru.ildar.schoolpoint.education.application.dto.audio;

/**
 * One attach candidate for the exercise-audio picker.
 * <p>
 * Only lesson-less {@code AUDIO} assets available to the caller (own uploads
 * or assets referenced by visible exercises). Metadata only — no bytes.
 * {@code alreadyAttached} marks assets already bound to the requesting
 * exercise (re-attach stays allowed by the model, the flag is UX-only).
 * <p>
 * {@code lessonOwned} is the lesson-editor picker flag: {@code true} when the
 * asset is already owned by the requested lesson and the client may commit it
 * into a document block directly (no import needed); {@code false} for the
 * exercise picker and for lesson-less candidates (the lesson editor must
 * import those server-side first — a lesson document may only reference
 * lesson-owned assets).
 */
public record AvailableAudioAssetDto(
        String assetStorageKey,
        String title,
        Long sizeBytes,
        String mimeType,
        boolean alreadyAttached,
        boolean lessonOwned
) {
    /** Exercise-picker signature: candidates are always lesson-less. */
    public AvailableAudioAssetDto(
            String assetStorageKey,
            String title,
            Long sizeBytes,
            String mimeType,
            boolean alreadyAttached) {
        this(assetStorageKey, title, sizeBytes, mimeType, alreadyAttached, false);
    }
}
