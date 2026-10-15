package ru.ildar.schoolpoint.education.application.dto.audio;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;
import java.util.UUID;

/**
 * Request to reorder the audio resources of an Exercise (Phase 6.1).
 * <p>
 * {@code audioIds} carries the desired order (first = position 0). It must
 * contain exactly the set of active audio documents of the exercise — no
 * unknown, deleted, or foreign ids, and no omissions. The service persists
 * dense positions {@code 0..n-1}, so callers never invent {@code sort_order}
 * values and invalid orders are rejected instead of stored.
 */
public record ReorderExerciseAudioRequest(
        @NotEmpty(message = "audioIds must not be empty")
        List<UUID> audioIds
) {
}
