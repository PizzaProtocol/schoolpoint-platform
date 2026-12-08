package ru.ildar.schoolpoint.education.application.dto.student;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;

/**
 * Student-safe view of a published question from a live Exercise (legacy flow, no ExerciseReference).
 *
 * <p>This DTO mirrors the structure of the assessment student endpoints:
 * - For INPUT/FILL_GAPS/FILL_IN_BLANKS: content + sanitized inputs (no correct answers)
 * - For SHORT_TEXT/NUMBER: questionText + type + points (no correct answer)
 * - For SENTENCE_BUILDER: content + tokens (shuffled)
 *
 * <p><b>Security:</b> correct answers are never included. The snapshot of the published
 * version is used to build this response, ensuring students see exactly the version
 * they will answer against.
 *
 * @param questionVersionId    The UUID of the published question version — required for Legacy Submit API
 * @param questionId           The UUID of the question aggregate
 * @param questionText         The question text
 * @param questionType         Question type (INPUT, FILL_GAPS, FILL_IN_BLANKS, SHORT_TEXT, NUMBER, SENTENCE_BUILDER)
 * @param points               Max points for this question
 * @param content              Structured content elements (INPUT family only)
 * @param inputs               Sanitized input definitions without correct answers (INPUT family only)
 * @param answerFeedbackMode   Feedback mode (IMMEDIATE, CREATOR_ONLY, AFTER_COMPLETION)
 * @param explanation          Author's explanation (disclosed per feedback policy)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StudentLegacyQuestionResponse(
        UUID questionVersionId,
        UUID questionId,
        String questionText,
        QuestionType questionType,
        int points,
        List<InputContentElement> content,
        List<StudentInputDefinition> inputs,
        AnswerFeedbackMode answerFeedbackMode,
        String explanation
) {
}
