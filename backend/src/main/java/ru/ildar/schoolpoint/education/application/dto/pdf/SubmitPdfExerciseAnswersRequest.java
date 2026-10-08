package ru.ildar.schoolpoint.education.application.dto.pdf;

import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;

/**
 * Student submit for an interactive PDF/IMAGE exercise document.
 *
 * <p>Keys of {@code answers} are {@code pdf_exercise_fields.id} strings and must
 * exactly match the gradable (non-readOnly) fields of the document — a missing
 * or extra key is a 400. TEXT fields expect a string value, CHECKBOX fields
 * expect a boolean (lenient {@code "true"/"false"} strings are accepted),
 * TRUE_FALSE fields expect {@code "T"}, {@code "F"} or {@code ""} (empty =
 * unanswered; legacy booleans are normalized).
 *
 * @param documentId version of the document issued to the student
 * @param answers    answers per field, e.g. {@code {"<uuid>": "Иван", "<uuid>": true}}
 */
public record SubmitPdfExerciseAnswersRequest(
        @NotNull UUID documentId,
        @NotNull Map<String, Object> answers
) {
}
