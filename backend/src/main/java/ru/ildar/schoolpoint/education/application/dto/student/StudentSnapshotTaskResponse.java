package ru.ildar.schoolpoint.education.application.dto.student;

import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;

/**
 * Student-safe task view derived from an immutable {@code ExerciseSnapshotV2.TaskSnapshot}.
 *
 * <p>Only the definition data needed to render the task is exposed:
 * <ul>
 *   <li>{@code content} — the authored task stem (safe);</li>
 *   <li>{@code contentElements} + {@code inputs} — sanitized structured content
 *       (INPUT / FILL_GAPS / FILL_IN_BLANKS); correct answers are stripped;</li>
 *   <li>{@code options} — sanitized choice options (correct flag stripped);</li>
 *   <li>{@code tokens} — shuffled SENTENCE_BUILDER tokens (canonical order hidden).</li>
 * </ul>
 *
 * <p>{@code generalExplanation} and {@code stepByStepSolution} are intentionally NOT
 * part of the student view: feedback disclosure is governed by the answer feedback policy,
 * not by the rendering snapshot.
 *
 * @param exerciseReferenceId  ExerciseReference identifier (BIGINT)
 * @param taskId               task identifier within the snapshot (UUID)
 * @param position             task position
 * @param taskType             task type name
 * @param content              task content/stem
 * @param contentElements      structured content elements (INPUT family only)
 * @param inputs               sanitized input definitions (INPUT family only)
 * @param options              sanitized choice options (choice types only)
 * @param tokens               shuffled SENTENCE_BUILDER tokens (SENTENCE_BUILDER only)
 */
public record StudentSnapshotTaskResponse(
        Long exerciseReferenceId,
        UUID taskId,
        int position,
        String taskType,
        String content,
        List<InputContentElement> contentElements,
        List<StudentInputDefinition> inputs,
        List<StudentSnapshotOptionResponse> options,
        List<SentenceToken> tokens
) {
}
