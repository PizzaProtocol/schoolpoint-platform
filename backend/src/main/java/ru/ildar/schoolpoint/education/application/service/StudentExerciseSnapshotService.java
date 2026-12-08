package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.assessment.application.service.SentencePresentationOrder;
import ru.ildar.schoolpoint.assessment.application.service.SentenceTokenShuffler;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.education.application.dto.student.StudentLessonActivitiesResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotOptionResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotQuestionResponse;
import ru.ildar.schoolpoint.education.application.dto.student.StudentSnapshotTaskResponse;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ExerciseReference;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV1;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV2;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;

/**
 * Read-side service that builds the student-facing content of a published lesson
 * from immutable {@link ExerciseReference} snapshots.
 *
 * <p><b>Snapshot is the sole source of truth.</b> For an Activity with an active
 * ExerciseReference the live Exercise/Question tables are never queried: the
 * {@code ExerciseReference.snapshot} JSONB is deserialized and mapped to
 * student-safe DTOs. Editing or deleting the source library exercise has zero
 * effect on this path.
 *
 * <p>Supported snapshot schema versions:
 * <ul>
 *   <li>{@link ExerciseSnapshotV1#CURRENT_VERSION} — flat questions;</li>
 *   <li>{@link ExerciseSnapshotV2#CURRENT_VERSION} — Question → Tasks[] → Options[].</li>
 * </ul>
 *
 * <p><b>Answer flow.</b> This service is read-only. Answers are submitted through the
 * existing student question endpoints ({@code GET /api/v1/questions/{questionId}/student}
 * and {@code POST /api/v1/questions/{questionVersionId}/answer}), which grade against the
 * live published question version. No parallel answer system is introduced here.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StudentExerciseSnapshotService {

    private final EducationActivityRepository activityRepository;
    private final EducationLessonRepository lessonRepository;
    private final ExerciseReferenceRepository exerciseReferenceRepository;
    private final ObjectMapper objectMapper;
    private final SentenceTokenShuffler sentenceTokenShuffler;

    /**
     * Builds the student view of every non-deleted Activity of the lesson.
     *
     * <p>The lesson is reloaded inside this read-only transaction: the caller passes only
     * identifiers, so no detached entity/lazy proxy crosses the authorization boundary.
     *
     * @param lessonId the lesson already authorized for the current student
     * @param topicId  the owning topic (structural scope)
     * @return student-facing lesson content (snapshot-backed activities carry questions)
     */
    public StudentLessonActivitiesResponse getStudentActivities(Long lessonId, Long topicId) {
        Lesson lesson = lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(lessonId, topicId)
                .orElseThrow(() -> new IllegalStateException(
                        "Lesson not found while building student activities: " + lessonId));
        List<Activity> activities = activityRepository
                .findByLessonIdAndIsDeletedFalseOrderBySortOrderAsc(lesson.getId());

        List<StudentSnapshotActivityResponse> responses = new ArrayList<>(activities.size());
        for (Activity activity : activities) {
            responses.add(toActivityResponse(activity));
        }

        return new StudentLessonActivitiesResponse(
                lesson.getId(),
                lesson.getTopic().getId(),
                lesson.getTitle(),
                lesson.getDescription(),
                lesson.getPublishedVersion(),
                lesson.getStatus() != null ? lesson.getStatus().name() : null,
                responses
        );
    }


    /**
     * Reads a single question from an ExerciseReference snapshot by question ID.
     * Uses the version-aware snapshot deserialization logic.
     *
     * @param exerciseReferenceId the ExerciseReference ID
     * @param questionSnapshotId  the question snapshot ID (UUID)
     * @return the student-safe question response, or null if not found
     */
    public StudentSnapshotQuestionResponse getQuestionFromSnapshot(Long exerciseReferenceId, UUID questionSnapshotId) {
        ExerciseReference reference = exerciseReferenceRepository.findById(exerciseReferenceId)
                .orElseThrow(() -> new NotFoundException(
                        "ExerciseReference not found: " + exerciseReferenceId));

        if (Boolean.TRUE.equals(reference.isDeleted())) {
            throw new NotFoundException("ExerciseReference not found: " + exerciseReferenceId);
        }

        Activity activity = activityRepository.findByIdAndIsDeletedFalse(reference.getActivityId())
                .orElseThrow(() -> new NotFoundException(
                        "Activity not found for ExerciseReference: " + exerciseReferenceId));

        SnapshotContent content = readSnapshot(activity, reference);
        return content.questions().stream()
                .filter(q -> q.questionId() != null && q.questionId().equals(questionSnapshotId))
                .findFirst()
                .orElse(null);
    }

    private StudentSnapshotActivityResponse toActivityResponse(Activity activity) {
        ExerciseReference reference = exerciseReferenceRepository
                .findActiveByActivityId(activity.getId())
                .orElse(null);

        if (reference == null) {
            // Legacy Activity (created before ExerciseReference). There is no immutable
            // snapshot to render, but the activity may have a live exerciseId.
            // The frontend will fetch questions via the legacy endpoint.
            return new StudentSnapshotActivityResponse(
                    activity.getId(),
                    activity.getCode(),
                    activity.getTitle(),
                    activity.getDescription(),
                    activity.getActivityType() != null ? activity.getActivityType().name() : null,
                    activity.getSortOrder(),
                    activity.getExerciseId(),        // exerciseId for legacy flow
                    null,                             // no ExerciseReference
                    null,                             // exerciseTitle from live exercise not exposed here
                    null,                             // exerciseCode from live exercise not exposed here
                    null,                             // no snapshot schema version
                    false,                            // snapshotBacked = false
                    0,                                // questionCount not known here
                    0L,                               // totalPoints not known here
                    List.of()                         // questions loaded separately
            );
        }

        SnapshotContent content = readSnapshot(activity, reference);
        return new StudentSnapshotActivityResponse(
                activity.getId(),
                activity.getCode(),
                activity.getTitle(),
                activity.getDescription(),
                activity.getActivityType() != null ? activity.getActivityType().name() : null,
                activity.getSortOrder(),
                null,                                 // no live exerciseId for snapshot-backed
                reference.getId(),
                content.exerciseTitle(),
                content.exerciseCode(),
                content.schemaVersion(),
                true,
                content.questions().size(),
                content.totalPoints(),
                content.questions()
        );
    }

    /**
     * Deserializes the stored snapshot according to its schema version.
     * Version consistency is validated against the snapshot's own {@code schemaVersion}
     * field so a corrupt row fails loudly instead of rendering wrong content.
     */

    /**
     * Returns the raw deserialized snapshot for server-side answer validation.
     * This is internal (not student-safe) and includes correct answers.
     *
     * @param exerciseReferenceId the ExerciseReference ID
     * @return the raw snapshot (ExerciseSnapshotV1 or ExerciseSnapshotV2)
     */
    public Object getRawSnapshot(Long exerciseReferenceId) {
        ExerciseReference reference = exerciseReferenceRepository.findById(exerciseReferenceId)
                .orElseThrow(() -> new NotFoundException(
                        "ExerciseReference not found: " + exerciseReferenceId));

        if (Boolean.TRUE.equals(reference.isDeleted())) {
            throw new NotFoundException("ExerciseReference not found: " + exerciseReferenceId);
        }

        Integer schemaVersion = reference.getSnapshotSchemaVersion();
        if (schemaVersion == null) {
            throw new BusinessException("ExerciseReference snapshotSchemaVersion is null: " + reference.getId());
        }

        try {
            if (schemaVersion == ExerciseSnapshotV1.CURRENT_VERSION) {
                return objectMapper.readValue(reference.getSnapshot(), ExerciseSnapshotV1.class);
            }
            if (schemaVersion == ExerciseSnapshotV2.CURRENT_VERSION) {
                return objectMapper.readValue(reference.getSnapshot(), ExerciseSnapshotV2.class);
            }
            throw new BusinessException(
                    "Unsupported ExerciseReference snapshot schema version: " + schemaVersion
                            + " for exerciseReference: " + exerciseReferenceId);
        } catch (BusinessException | NotFoundException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException(
                    "Failed to deserialize snapshot for exerciseReference: " + exerciseReferenceId, e);
        }
    }

    private SnapshotContent readSnapshot(Activity activity, ExerciseReference reference) {
        Integer schemaVersion = reference.getSnapshotSchemaVersion();
        if (schemaVersion == null) {
            throw new IllegalStateException(
                    "ExerciseReference snapshotSchemaVersion is null for activity: " + activity.getId());
        }

        try {
            if (schemaVersion == ExerciseSnapshotV1.CURRENT_VERSION) {
                ExerciseSnapshotV1 snapshot =
                        objectMapper.readValue(reference.getSnapshot(), ExerciseSnapshotV1.class);
                if (snapshot == null) {
                    throw new IllegalStateException(
                            "Deserialized ExerciseSnapshotV1 is null for activity: " + activity.getId());
                }
                if (snapshot.schemaVersion() != schemaVersion) {
                    throw new IllegalStateException(
                            "Snapshot schemaVersion (" + snapshot.schemaVersion()
                                    + ") does not match ExerciseReference.snapshotSchemaVersion ("
                                    + schemaVersion + ") for activity: " + activity.getId());
                }
                return buildV1(activity, snapshot, reference);
            }
            if (schemaVersion == ExerciseSnapshotV2.CURRENT_VERSION) {
                ExerciseSnapshotV2 snapshot =
                        objectMapper.readValue(reference.getSnapshot(), ExerciseSnapshotV2.class);
                if (snapshot == null) {
                    throw new IllegalStateException(
                            "Deserialized ExerciseSnapshotV2 is null for activity: " + activity.getId());
                }
                if (snapshot.schemaVersion() != schemaVersion) {
                    throw new IllegalStateException(
                            "Snapshot schemaVersion (" + snapshot.schemaVersion()
                                    + ") does not match ExerciseReference.snapshotSchemaVersion ("
                                    + schemaVersion + ") for activity: " + activity.getId());
                }
                return buildV2(activity, snapshot, reference);
            }
            throw new IllegalStateException(
                    "Unsupported ExerciseReference snapshot schema version: " + schemaVersion
                            + " for activity: " + activity.getId()
                            + ". Supported: " + ExerciseSnapshotV1.CURRENT_VERSION
                            + " (V1), " + ExerciseSnapshotV2.CURRENT_VERSION + " (V2).");
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException(
                    "Failed to deserialize ExerciseSnapshotV" + schemaVersion
                            + " for activity: " + activity.getId(), e);
        }
    }

    // ── V1 mapping ─────────────────────────────────────────────────────────

    private SnapshotContent buildV1(Activity activity, ExerciseSnapshotV1 snapshot, ExerciseReference reference) {
        List<ExerciseSnapshotV1.QuestionSnapshot> sourceQuestions =
                snapshot.questions() != null ? snapshot.questions() : List.of();

        List<StudentSnapshotQuestionResponse> questions = new ArrayList<>(sourceQuestions.size());
        long totalPoints = 0L;
        for (ExerciseSnapshotV1.QuestionSnapshot question : sourceQuestions) {
            if (question == null) {
                continue;
            }
            questions.add(mapQuestionV1(question, reference.getId()));
            totalPoints += question.points() != null ? question.points() : 0L;
        }

        return new SnapshotContent(
                snapshot.title(),
                snapshot.code(),
                ExerciseSnapshotV1.CURRENT_VERSION,
                questions,
                totalPoints
        );
    }

    private StudentSnapshotQuestionResponse mapQuestionV1(ExerciseSnapshotV1.QuestionSnapshot question, Long exerciseReferenceId) {
        QuestionType type = parseQuestionType(question.questionType());

        List<InputContentElement> contentElements = List.of();
        List<StudentInputDefinition> inputs = List.of();
        List<StudentSnapshotOptionResponse> options = List.of();
        List<SentenceToken> tokens = List.of();

        if (type != null) {
            switch (type) {
                case INPUT, FILL_GAPS, FILL_IN_BLANKS -> {
                    SanitizedInput input = sanitizeInputContent(question.contentJson());
                    contentElements = input.contentElements();
                    inputs = input.inputs();
                }
                case SENTENCE_BUILDER -> tokens = sanitizeSentenceTokens(question.contentJson());
                case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE ->
                        options = sanitizeOptionsV1(question.options());
                case SHORT_TEXT, NUMBER, EXPRESSION -> {
                    // Simple value types: provide a single input definition for the answer field.
                    // The correct answer is stored in the first option's text (not exposed).
                    // Note: EXPRESSION type is not yet supported by Snapshot evaluator (in UNSUPPORTED_TYPES),
                    // but the DTO structure is provided for future compatibility.
                    InputType inputType = switch (type) {
                        case SHORT_TEXT, EXPRESSION -> InputType.TEXT;
                        case NUMBER -> InputType.NUMBER;
                        default -> InputType.TEXT;
                    };
                    contentElements = List.of(new InputContentElement("INPUT", null, "answer", null));
                    inputs = List.of(new StudentInputDefinition(
                            "answer", inputType, EvaluationMode.IMMEDIATE));
                }
                default -> {
                    // INTERACTIVE_PDF / INTERACTIVE_IMAGE / MATCHING / ORDERING / unsupported types
                    // No student-safe content in the snapshot
                }
            }
        }

        return new StudentSnapshotQuestionResponse(
                exerciseReferenceId,
                question.id(),
                question.title(),
                question.questionText(),
                question.questionType(),
                question.difficultyLevel(),
                question.points(),
                contentElements,
                inputs,
                options,
                tokens,
                List.of()
        );
    }

    // ── V2 mapping ─────────────────────────────────────────────────────────

    private SnapshotContent buildV2(Activity activity, ExerciseSnapshotV2 snapshot, ExerciseReference reference) {
        List<ExerciseSnapshotV2.QuestionSnapshotV2> sourceQuestions =
                snapshot.questions() != null ? snapshot.questions() : List.of();

        List<StudentSnapshotQuestionResponse> questions = new ArrayList<>(sourceQuestions.size());
        long totalPoints = 0L;
        for (ExerciseSnapshotV2.QuestionSnapshotV2 question : sourceQuestions) {
            if (question == null) {
                continue;
            }
            questions.add(mapQuestionV2(question, reference.getId()));
            totalPoints += question.points() != null ? question.points() : 0L;
        }

        return new SnapshotContent(
                snapshot.title(),
                snapshot.code(),
                ExerciseSnapshotV2.CURRENT_VERSION,
                questions,
                totalPoints
        );
    }

    private StudentSnapshotQuestionResponse mapQuestionV2(ExerciseSnapshotV2.QuestionSnapshotV2 question, Long exerciseReferenceId) {
        QuestionType type = parseQuestionType(question.questionType());

        List<InputContentElement> contentElements = List.of();
        List<StudentInputDefinition> inputs = List.of();
        List<StudentSnapshotOptionResponse> options = List.of();
        List<SentenceToken> tokens = List.of();

        if (type != null) {
            switch (type) {
                case INPUT, FILL_GAPS, FILL_IN_BLANKS -> {
                    SanitizedInput input = sanitizeInputContent(question.contentJson());
                    contentElements = input.contentElements();
                    inputs = input.inputs();
                }
                case SENTENCE_BUILDER -> tokens = sanitizeSentenceTokens(question.contentJson());
                case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE ->
                        options = sanitizeOptionsV2(question.options());
                default -> {
                    // simple-value and interactive types: nothing safe to expose here
                }
            }
        }

        List<ExerciseSnapshotV2.TaskSnapshot> sourceTasks =
                question.tasks() != null ? question.tasks() : List.of();
        List<StudentSnapshotTaskResponse> tasks = new ArrayList<>(sourceTasks.size());
        for (ExerciseSnapshotV2.TaskSnapshot task : sourceTasks) {
            if (task == null) {
                continue;
            }
            tasks.add(mapTaskV2(task, exerciseReferenceId));
        }

        return new StudentSnapshotQuestionResponse(
                exerciseReferenceId,
                question.id(),
                question.title(),
                question.questionText(),
                question.questionType(),
                question.difficultyLevel(),
                question.points(),
                contentElements,
                inputs,
                options,
                tokens,
                tasks
        );
    }

    private StudentSnapshotTaskResponse mapTaskV2(ExerciseSnapshotV2.TaskSnapshot task, Long exerciseReferenceId) {
        QuestionType taskType = parseQuestionType(task.taskType());

        List<InputContentElement> contentElements = List.of();
        List<StudentInputDefinition> inputs = List.of();
        List<StudentSnapshotOptionResponse> options = List.of();
        List<SentenceToken> tokens = List.of();

        if (taskType != null) {
            switch (taskType) {
                case INPUT, FILL_GAPS, FILL_IN_BLANKS -> {
                    SanitizedInput input = sanitizeInputContent(task.contentJson());
                    contentElements = input.contentElements();
                    inputs = input.inputs();
                }
                case SENTENCE_BUILDER -> tokens = sanitizeSentenceTokens(task.contentJson());
                case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE ->
                        options = sanitizeOptionsV2(task.options());
                case SHORT_TEXT, NUMBER, EXPRESSION -> {
                    // Simple value types: provide a single input definition for the answer field.
                    // Note: EXPRESSION type is not yet supported by Snapshot evaluator (in UNSUPPORTED_TYPES),
                    // but the DTO structure is provided for future compatibility.
                    InputType inputType = switch (taskType) {
                        case SHORT_TEXT, EXPRESSION -> InputType.TEXT;
                        case NUMBER -> InputType.NUMBER;
                        default -> InputType.TEXT;
                    };
                    contentElements = List.of(new InputContentElement("INPUT", null, "answer", null));
                    inputs = List.of(new StudentInputDefinition(
                            "answer", inputType, EvaluationMode.IMMEDIATE));
                }
                default -> {
                    // INTERACTIVE_* / MATCHING / ORDERING / unsupported types
                }
            }
        }

        return new StudentSnapshotTaskResponse(
                exerciseReferenceId,
                task.id(),
                task.position(),
                task.taskType(),
                task.content(),
                contentElements,
                inputs,
                options,
                tokens
        );
    }

    // ── Sanitizers ─────────────────────────────────────────────────────────

    /**
     * Parses structured INPUT-family content and strips every correct answer:
     * only {@code content} elements and {@code id/inputType/evaluationMode} survive.
     */
    private SanitizedInput sanitizeInputContent(String contentJson) {
        if (contentJson == null || contentJson.isBlank()) {
            return new SanitizedInput(List.of(), List.of());
        }
        try {
            InputQuestionContent parsed = objectMapper.readValue(contentJson, InputQuestionContent.class);
            List<InputContentElement> elements =
                    parsed.content() != null ? parsed.content() : List.of();
            List<StudentInputDefinition> definitions = parsed.inputs() == null
                    ? List.of()
                    : parsed.inputs().stream()
                            .filter(Objects::nonNull)
                            .map(d -> new StudentInputDefinition(
                                    d.id(), d.inputType(), d.effectiveEvaluationMode()))
                            .toList();
            return new SanitizedInput(elements, definitions);
        } catch (Exception e) {
            log.warn("Cannot sanitize structured snapshot content: {}", e.getMessage());
            return new SanitizedInput(List.of(), List.of());
        }
    }

    private List<StudentSnapshotOptionResponse> sanitizeOptionsV1(
            List<ExerciseSnapshotV1.OptionSnapshot> options) {
        if (options == null || options.isEmpty()) {
            return List.of();
        }
        return options.stream()
                .filter(Objects::nonNull)
                .map(o -> new StudentSnapshotOptionResponse(o.id(), o.text(), o.orderNumber()))
                .toList();
    }

    private List<StudentSnapshotOptionResponse> sanitizeOptionsV2(
            List<ExerciseSnapshotV2.OptionSnapshot> options) {
        if (options == null || options.isEmpty()) {
            return List.of();
        }
        return options.stream()
                .filter(Objects::nonNull)
                .map(o -> new StudentSnapshotOptionResponse(o.id(), o.text(), o.orderNumber()))
                .toList();
    }

    /**
     * Returns tokens in the authored presentation order when it is a valid permutation;
     * otherwise falls back to a shuffle that never equals the canonical (answer) order.
     */
    private List<SentenceToken> sanitizeSentenceTokens(String contentJson) {
        if (contentJson == null || contentJson.isBlank()) {
            return List.of();
        }
        try {
            SentenceBuilderContent content =
                    objectMapper.readValue(contentJson, SentenceBuilderContent.class);
            List<SentenceToken> canonical = content.tokens();
            if (canonical == null || canonical.isEmpty()) {
                return List.of();
            }
            List<SentenceToken> ordered =
                    SentencePresentationOrder.apply(canonical, content.presentationOrder());
            if (ordered != null) {
                return ordered;
            }
            if (canonical.size() < 2) {
                return List.copyOf(canonical);
            }
            return sentenceTokenShuffler.shuffleDifferentFromCanonical(canonical);
        } catch (Exception e) {
            log.warn("Cannot sanitize SENTENCE_BUILDER snapshot content: {}", e.getMessage());
            return List.of();
        }
    }

    private QuestionType parseQuestionType(String name) {
        if (name == null || name.isBlank()) {
            return null;
        }
        try {
            return QuestionType.valueOf(name);
        } catch (IllegalArgumentException e) {
            log.warn("Unknown question type in exercise snapshot: {}", name);
            return null;
        }
    }

    private record SanitizedInput(
            List<InputContentElement> contentElements,
            List<StudentInputDefinition> inputs
    ) {
    }

    private record SnapshotContent(
            String exerciseTitle,
            String exerciseCode,
            Integer schemaVersion,
            List<StudentSnapshotQuestionResponse> questions,
            long totalPoints
    ) {
    }
}
