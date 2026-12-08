package ru.ildar.schoolpoint.education.application.dto.student;

import java.util.List;

/**
 * Student-facing representation of one Activity within a published lesson.
 *
 * <p>If the Activity has an active {@code ExerciseReference}, the content is built
 * <b>exclusively</b> from the immutable snapshot ({@code snapshotBacked = true}).
 * The live Exercise/Question tables are not read for that path, so a later edit of
 * the source library exercise cannot change what the student sees.
 *
 * <p>Activities without an ExerciseReference (legacy data) are returned with
 * {@code snapshotBacked = false}. They may have a live {@code exerciseId} linking
 * to an Exercise with published questions, which are served via a separate
 * legacy endpoint ({@code GET /activities/{activityId}/legacy-questions}).
 *
 * @param activityId            activity identifier
 * @param exerciseId            live exercise id (null for snapshot-backed or activities without exercise)
 * @param exerciseReferenceId   active ExerciseReference id (null for legacy activities)
 * @param snapshotSchemaVersion snapshot schema version (1 or 2; null for legacy)
 * @param snapshotBacked        true when the content came from an immutable snapshot
 * @param questions             sanitized snapshot questions (empty for legacy)
 */
public record StudentSnapshotActivityResponse(
        Long activityId,
        String code,
        String title,
        String description,
        String activityType,
        Integer sortOrder,
        Long exerciseId,
        Long exerciseReferenceId,
        String exerciseTitle,
        String exerciseCode,
        Integer snapshotSchemaVersion,
        boolean snapshotBacked,
        int questionCount,
        long totalPoints,
        List<StudentSnapshotQuestionResponse> questions
) {
}
