package ru.ildar.schoolpoint.education.application.dto.student;

import java.util.UUID;

/**
 * Student-safe answer option derived from an immutable ExerciseReference snapshot.
 *
 * <p><b>Security:</b> the {@code isCorrect} flag is NEVER exposed to the student —
 * the snapshot stores it, but the student view must not reveal which option is correct.
 *
 * @param id          option identifier (UUID from the snapshot)
 * @param text        option text
 * @param orderNumber presentation order within the question/task
 */
public record StudentSnapshotOptionResponse(
        UUID id,
        String text,
        int orderNumber
) {
}
