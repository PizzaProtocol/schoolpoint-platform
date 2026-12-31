package ru.ildar.schoolpoint.media.application.dto;

import ru.ildar.schoolpoint.media.domain.model.AssetType;

import java.time.Instant;

/**
 * Response of the lesson audio import endpoint.
 * <p>
 * A lesson-owned copy of the source AUDIO asset is created server-side (or
 * the existing lesson-owned asset is returned for an idempotent re-attach).
 * Both {@code assetUuid} and {@code assetStorageKey} carry the lesson-owned
 * storage key consumed by the playback/stream endpoint and lesson document
 * AUDIO blocks.
 */
public record ImportedLessonAudioDto(
        Long id,
        Long lessonId,
        AssetType assetType,
        String originalName,
        String mimeType,
        Long sizeBytes,
        String assetUuid,
        String assetStorageKey,
        String title,
        String sha256,
        Instant createdAt
) {
}
