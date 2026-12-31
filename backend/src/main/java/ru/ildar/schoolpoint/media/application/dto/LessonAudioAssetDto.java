package ru.ildar.schoolpoint.media.application.dto;

import java.time.Instant;

/**
 * Read-side model for the lesson "Аудио урока" section.
 * <p>
 * Lists AUDIO assets owned by a lesson (imported from exercise/lesson-less
 * audio or uploaded directly into the lesson). {@code assetUuid} is the
 * storage key consumed by the streaming endpoint / SchoolPointAudioPlayer.
 * {@code title} is the display title (explicit title or original filename).
 */
public record LessonAudioAssetDto(
        Long id,
        Long lessonId,
        String assetUuid,
        String title,
        String originalName,
        String mimeType,
        Long sizeBytes,
        Instant createdAt
) {
}
