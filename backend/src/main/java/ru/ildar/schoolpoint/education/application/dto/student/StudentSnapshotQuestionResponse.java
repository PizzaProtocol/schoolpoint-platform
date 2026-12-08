package ru.ildar.schoolpoint.education.application.dto.student;

import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;

/**
 * Student-safe question view derived from an immutable ExerciseReference snapshot.
 *
 * <p>Supported snapshot versions:
 * <ul>
 *   <li><b>V1</b> ({@code ExerciseSnapshotV1.QuestionSnapshot}) — flat question with
 *       {@code contentJson} and flat {@code options}; mapped to
 *       {@code contentElements/inputs}, {@code options} or {@code tokens} depending on
 *       {@code questionType}. {@code tasks} stays empty.</li>
 *   <li><b>V2</b> ({@code ExerciseSnapshotV2.QuestionSnapshotV2}) — full
 *       {@code Question → Tasks[] → Options[]} structure; mapped to {@code tasks}
 *       (and to question-level fields for V1 compatibility).</li>
 * </ul>
 *
 * <p><b>Security:</b> the view never contains correct answers:
 * <ul>
 *   <li>{@code inputs[].correctAnswers} are stripped;</li>
 *   <li>{@code options[].isCorrect} is stripped;</li>
 *   <li>for simple-value types ({@code SHORT_TEXT}, {@code NUMBER}, {@code EXPRESSION})
 *       the snapshot stores the correct answer as the single option text, so options are
 *       omitted entirely;</li>
 *   <li>{@code SENTENCE_BUILDER} tokens are shuffled (canonical order is the answer).</li>
 * </ul>
 *
 * @param exerciseReferenceId  ExerciseReference identifier (BIGINT)
 * @param questionId           question identifier within the snapshot (UUID)
 * @param title                question title
 * @param questionText         question text
 * @param questionType         question type name from the snapshot
 * @param difficultyLevel      difficulty level
 * @param points               max points
 * @param contentElements      structured content elements (INPUT family only)
 * @param inputs               sanitized input definitions (INPUT family only)
 * @param options              sanitized choice options (choice types only)
 * @param tokens               shuffled sentence-builder tokens (SENTENCE_BUILDER only)
 * @param tasks                V2 task list; empty for V1
 */
public record StudentSnapshotQuestionResponse(
        Long exerciseReferenceId,
        UUID questionId,
        String title,
        String questionText,
        String questionType,
        Integer difficultyLevel,
        Integer points,
        List<InputContentElement> contentElements,
        List<StudentInputDefinition> inputs,
        List<StudentSnapshotOptionResponse> options,
        List<SentenceToken> tokens,
        List<StudentSnapshotTaskResponse> tasks
) {
}
