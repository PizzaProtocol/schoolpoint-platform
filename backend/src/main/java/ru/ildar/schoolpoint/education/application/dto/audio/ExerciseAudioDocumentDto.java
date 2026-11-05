package ru.ildar.schoolpoint.education.application.dto.audio;

import java.time.Instant;
import java.util.UUID;

/**
 * Immutable DTO describing an Exercise-level audio resource (Phase 6.1).
 * The binary audio itself is referenced via {@code mediaAssetId} (MediaAsset subsystem);
 * {@code assetStorageKey} is the opaque server-generated UUID the audio streaming
 * endpoint ({@code GET /api/v1/assets/{assetUuid}/stream}) is addressed by — the same
 * convention Lesson AUDIO blocks persist as {@code data.assetId}. It is NOT a
 * filesystem path: physical locations are never exposed.
 * {@code sortOrder} carries the deterministic position within the exercise.
 */
public record ExerciseAudioDocumentDto(
        UUID id,
        Long exerciseId,
        Long mediaAssetId,
        String assetStorageKey,
        String title,
        int sortOrder,
        Boolean binaryAvailable,
        Boolean isDeleted,
        Instant deletedAt,
        Long deletedBy,
        String deletedByName,
        String deletionReason,
        String deletionExplanation
) {
}
