package ru.ildar.schoolpoint.education.application.service.snapshot;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.exception.ExpressionContractException;
import ru.ildar.schoolpoint.assessment.application.exception.ExpressionTechnicalFailureException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationRequest;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationResult;
import ru.ildar.schoolpoint.assessment.application.dto.RecommendationDto;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationResult;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationStatus;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidator;
import ru.ildar.schoolpoint.assessment.application.validation.input.InputAnswerValidator;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import org.springframework.security.access.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.service.StudentExerciseSnapshotService;
import ru.ildar.schoolpoint.education.domain.model.ExerciseReference;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV1;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV2;
import ru.ildar.schoolpoint.question.enums.AttemptSource;
import ru.ildar.schoolpoint.question.enums.QuestionAttemptType;
import ru.ildar.schoolpoint.question.entity.StudentQuestionAttemptEntity;
import ru.ildar.schoolpoint.question.repository.StudentQuestionAttemptRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.progression.domain.XpGainResult;
import ru.ildar.schoolpoint.user.service.XpService;

import java.util.stream.Collectors;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * Серверный сценарий отправки ответа студента на вопрос из ExerciseReference Snapshot.
 *
 * <p>Полный поток с поддержкой идемпотентности:
 * <ol>
 *   <li>Загружает ExerciseReference по ID (только активную).</li>
 *   <li>Читает снэпшот через существующий version-aware Snapshot Reader.</li>
 *   <li>Проверяет ответ на основе данных снэпшота.</li>
 *   <li>Блокирует StudentProfile через PESSIMISTIC_WRITE (в начале транзакции).</li>
 *   <li>Атомарно вставляет попытку с idempotency_key (INSERT ... ON CONFLICT).</li>
 *   <li>При конфликте — возвращает кэшированный результат.</li>
 *   <li>При успешной вставке — проверяет ответ, дедуплицирует XP, сохраняет результат.</li>
 *   <li>Все в одной транзакции.</li>
 * </ol>
 *
 * <p>Не публикует QuestionSolvedEvent — избегает двойной обработки геймификации.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SnapshotQuestionAttemptService {

    private final ExerciseReferenceRepository exerciseReferenceRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final StudentQuestionAttemptRepository attemptRepository;
    private final StudentExerciseSnapshotService snapshotReader;
    private final XpService xpService;
    private final CurrentUserProvider currentUserProvider;
    private final List<InputAnswerValidator> validators;
    private final ExpressionValidator expressionValidator;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @PersistenceContext
    private EntityManager entityManager;

    // ── Supported types for auto-checking ────────────────────────────────

    private static final List<QuestionType> CHOICE_TYPES = List.of(
            QuestionType.SINGLE_CHOICE,
            QuestionType.MULTIPLE_CHOICE,
            QuestionType.TRUE_FALSE
    );

    private static final List<QuestionType> SIMPLE_VALUE_TYPES = List.of(
            QuestionType.SHORT_TEXT,
            QuestionType.NUMBER
    );

    private static final List<QuestionType> STRUCTURED_TYPES = List.of(
            QuestionType.INPUT,
            QuestionType.FILL_GAPS,
            QuestionType.FILL_IN_BLANKS
    );

    private static final List<QuestionType> SUPPORTED_TYPES = java.util.stream.Stream.of(
            CHOICE_TYPES, SIMPLE_VALUE_TYPES, STRUCTURED_TYPES,
            List.of(QuestionType.SENTENCE_BUILDER),
            List.of(QuestionType.EXPRESSION)
    ).flatMap(List::stream).collect(Collectors.toUnmodifiableList());

    // ── Unsupported types (explicitly NOT supported) ─────────────────────

    private static final List<QuestionType> UNSUPPORTED_TYPES = List.of(
            QuestionType.INTERACTIVE_PDF,
            QuestionType.INTERACTIVE_IMAGE,
            QuestionType.MATCHING,
            QuestionType.ORDERING
    );

    /**
     * Endpoint: POST /api/v1/student/exercise-references/{exerciseReferenceId}/questions/{questionSnapshotId}/attempts
     */
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    @Transactional
    public SnapshotAttemptResult submitSnapshotAttempt(
            Long exerciseReferenceId,
            UUID questionSnapshotId,
            SnapshotAttemptRequest request) {

        Long studentId = currentUserProvider.getCurrentUserId();
        UUID idempotencyKey = request.idempotencyKey();

        // 0. IDEMPOTENCY FAST PATH — must run BEFORE loading the ExerciseReference
        // and reading the Snapshot: on a retry of an already-processed request those
        // may be gone (reference soft-deleted / snapshot rotated), yet the client is
        // entitled to the stored result.
        Optional<StudentQuestionAttemptEntity> replay =
                attemptRepository.findByIdempotencyKeyAndStudentProfileId(idempotencyKey, studentId);

        if (replay.isPresent()) {
            StudentQuestionAttemptEntity attempt = replay.get();

            // Ownership guard (defensive: the query is already scoped by studentId).
            if (!attempt.getStudentProfile().getId().equals(studentId)) {
                throw new AccessDeniedException("Idempotency key belongs to another student");
            }

            // Same logical request? Otherwise 409 Conflict. On match the previously
            // stored result is returned as-is: no answer re-check, no XP.
            assertSameIdempotentRequest(
                    attempt, exerciseReferenceId, questionSnapshotId,
                    objectMapperValueToString(request.answers()));

            return toSnapshotAttemptResult(attempt);
        }

        // 1. Load active ExerciseReference
        ExerciseReference reference = exerciseReferenceRepository.findById(exerciseReferenceId)
                .orElseThrow(() -> new NotFoundException(
                        "ExerciseReference not found: " + exerciseReferenceId));

        if (Boolean.TRUE.equals(reference.isDeleted())) {
            throw new NotFoundException("ExerciseReference not found: " + exerciseReferenceId);
        }

        // 2. Read raw snapshot via existing version-aware Snapshot Reader
        Object rawSnapshot = snapshotReader.getRawSnapshot(exerciseReferenceId);

        // 3. Find question and check answer based on snapshot version
        Integer schemaVersion = reference.getSnapshotSchemaVersion();
        Integer maxPoints;
        boolean correct;
        int earnedPoints;
        List<RecommendationDto> recommendations = List.of();

        try {
            if (schemaVersion == ExerciseSnapshotV1.CURRENT_VERSION && rawSnapshot instanceof ExerciseSnapshotV1 v1) {
                ExerciseSnapshotV1.QuestionSnapshot question = findQuestionV1(v1, questionSnapshotId);
                // V1 is a flat question -> one type for the whole question.
                QuestionType type = parseQuestionType(question.questionType());
                maxPoints = question.points() != null ? question.points() : 0;
                AnswerCheckResult result = checkAnswerV1(question, type, request.answers(), maxPoints);
                correct = result.correct();
                earnedPoints = result.earnedPoints();
                recommendations = result.recommendations();
            } else if (schemaVersion == ExerciseSnapshotV2.CURRENT_VERSION && rawSnapshot instanceof ExerciseSnapshotV2 v2) {
                ExerciseSnapshotV2.QuestionSnapshotV2 question = findQuestionV2(v2, questionSnapshotId);
                // V2 may contain several Tasks of DIFFERENT types, so there is no single
                // question type: every Task is checked by its own taskType inside checkAnswerV2.
                maxPoints = question.points() != null ? question.points() : 0;
                AnswerCheckResult result = checkAnswerV2(question, request.answers(), maxPoints);
                correct = result.correct();
                earnedPoints = result.earnedPoints();
                recommendations = result.recommendations();
            } else {
                throw new NotFoundException(
                        "Question not found in snapshot: " + questionSnapshotId);
            }
        } catch (ExpressionTechnicalFailureException e) {
            // Правило OQ-17: техническая невозможность проверить ответ не является ошибкой ученика
            // Не создаём попытку, не начисляем XP/баллы, не меняем прогресс
            // Возвращаем результат, указывающий на временную недоступность проверки
            log.warn("Expression check temporarily unavailable for student {} on exerciseReference {} questionSnapshot {}: {}",
                    studentId, exerciseReferenceId, questionSnapshotId, e.getMessage());

            // Возвращаем результат с correct=false, earnedPoints=0, maxPoints=0, xpAwarded=false
            // Но без сохранения попытки в БД
            return new SnapshotAttemptResult(
                    exerciseReferenceId,
                    questionSnapshotId,
                    false, // correct = false (не оценено)
                    0,     // earnedPoints = 0
                    0,     // maxPoints = 0 (неизвестно)
                    false, // xpAwarded = false
                    null,  // xpGainResult = null
                    Instant.now(),
                    recommendations
            );
        }

        // 4-8. Lock profile, atomic insert with idempotency, check previous, save attempt, award XP
        return saveAttemptAndAwardXp(
                studentId, reference, questionSnapshotId,
                correct, earnedPoints, maxPoints,
                recommendations,
                request.answers(), idempotencyKey
        );
    }

    // ── Question lookup ──────────────────────────────────────────────────

    private ExerciseSnapshotV1.QuestionSnapshot findQuestionV1(
            ExerciseSnapshotV1 snapshot, UUID questionSnapshotId) {
        return snapshot.questions().stream()
                .filter(q -> q.id() != null && q.id().equals(questionSnapshotId))
                .findFirst()
                .orElseThrow(() -> new NotFoundException(
                        "Question not found in snapshot V1: " + questionSnapshotId));
    }

    private ExerciseSnapshotV2.QuestionSnapshotV2 findQuestionV2(
            ExerciseSnapshotV2 snapshot, UUID questionSnapshotId) {
        return snapshot.questions().stream()
                .filter(q -> q.id() != null && q.id().equals(questionSnapshotId))
                .findFirst()
                .orElseThrow(() -> new NotFoundException(
                        "Question not found in snapshot V2: " + questionSnapshotId));
    }

    private QuestionType parseQuestionType(String typeName) {
        if (typeName == null || typeName.isBlank()) {
            return null;
        }
        try {
            return QuestionType.valueOf(typeName);
        } catch (IllegalArgumentException e) {
            log.warn("Unknown question type in exercise snapshot: {}", typeName);
            return null;
        }
    }

    // ── Answer checking ──────────────────────────────────────────────────

    private AnswerCheckResult checkAnswerV1(
            ExerciseSnapshotV1.QuestionSnapshot question,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {

        if (type == null || UNSUPPORTED_TYPES.contains(type)) {
            return new AnswerCheckResult(false, 0);
        }

        if (!SUPPORTED_TYPES.contains(type)) {
            return new AnswerCheckResult(false, 0);
        }

        if (CHOICE_TYPES.contains(type)) {
            return checkChoiceV1(question, answers, maxPoints);
        } else if (SIMPLE_VALUE_TYPES.contains(type)) {
            return checkSimpleValueV1(question, type, answers, maxPoints);
        } else if (STRUCTURED_TYPES.contains(type)) {
            return checkStructuredV1(question, type, answers, maxPoints);
        } else if (type == QuestionType.SENTENCE_BUILDER) {
            return checkSentenceBuilderV1(question, answers, maxPoints);
        } else if (type == QuestionType.EXPRESSION) {
            return checkExpressionV1(question, answers, maxPoints);
        } else {
            return new AnswerCheckResult(false, 0);
        }
    }

    /**
     * V2: checks every Task by its own {@code taskType} (NOT by question.questionType).
     * Each Task is validated independently against its own {@code task.options()};
     * the overall Question result is the AND of all Task results.
     */
    private AnswerCheckResult checkAnswerV2(
            ExerciseSnapshotV2.QuestionSnapshotV2 question,
            Map<String, String> answers,
            int maxPoints) {

        boolean hasSupportedTasks = false;
        AnswerCheckResult firstFailure = null;

        for (ExerciseSnapshotV2.TaskSnapshot task : question.tasks()) {
            QuestionType taskType = parseQuestionType(task.taskType());

            // After the first failure, only EXPRESSION Tasks are still evaluated.
            // This keeps an ExpressionContractException from any later EXPRESSION Task
            // from being masked, without extending checks for other Task types.
            if (firstFailure != null && taskType != QuestionType.EXPRESSION) {
                continue;
            }

            if (taskType == null) {
                // Unknown or missing taskType must never make the whole Question correct.
                if (firstFailure == null) {
                    firstFailure = new AnswerCheckResult(false, 0);
                }
                continue;
            }

            if (UNSUPPORTED_TYPES.contains(taskType)) {
                if (firstFailure == null) {
                    firstFailure = new AnswerCheckResult(false, 0);
                }
                continue;
            }

            // Defensive: any type that is neither explicitly supported nor explicitly
            // unsupported must never be silently skipped (that could make the whole
            // Question correct). Fail the attempt instead.
            if (!SUPPORTED_TYPES.contains(taskType)) {
                if (firstFailure == null) {
                    firstFailure = new AnswerCheckResult(false, 0);
                }
                continue;
            }

            hasSupportedTasks = true;

            // TaskSnapshot has no points of its own -> use the Question-level maxPoints.
            AnswerCheckResult taskResult;
            if (CHOICE_TYPES.contains(taskType)) {
                taskResult = checkChoiceV2ForTask(task, taskType, answers, maxPoints);
            } else if (SIMPLE_VALUE_TYPES.contains(taskType)) {
                taskResult = checkSimpleValueV2ForTask(task, taskType, answers, maxPoints);
            } else if (STRUCTURED_TYPES.contains(taskType)) {
                taskResult = checkStructuredV2ForTask(task, taskType, answers, maxPoints);
            } else if (taskType == QuestionType.SENTENCE_BUILDER) {
                taskResult = checkSentenceBuilderV2ForTask(task, taskType, answers, maxPoints);
            } else if (taskType == QuestionType.EXPRESSION) {
                taskResult = checkExpressionV2ForTask(task, answers, maxPoints);
            } else {
                taskResult = new AnswerCheckResult(false, 0);
            }

            if (!taskResult.correct() && firstFailure == null) {
                // Preserve validation status (e.g., INVALID_SYNTAX, NON_EVALUABLE, NOT_VERIFIED)
                // of the first unsuccessful Task. Later negative EXPRESSION results do not
                // overwrite it.
                firstFailure = taskResult;
            }
        }

        if (!hasSupportedTasks) {
            return new AnswerCheckResult(false, 0);
        }

        return firstFailure != null ? firstFailure : new AnswerCheckResult(true, maxPoints);
    }

    // ── EXPRESSION type checking (V1) ────────────────────────────────────

    /**
     * Checks EXPRESSION question in V1 snapshot.
     * Extracts correct answer from the single correct option and
     * delegates to ExpressionValidator for mathematical evaluation.
     * Answer key: {@code answer}.
     * Throws ExpressionContractException for INVALID_CONTRACT (configuration errors).
     * Throws ExpressionTechnicalFailureException for COMPUTATION_BUDGET_EXHAUSTED (technical failure, OQ-17).
     */
    private AnswerCheckResult checkExpressionV1(
            ExerciseSnapshotV1.QuestionSnapshot question,
            Map<String, String> answers,
            int maxPoints) {

        String studentAnswer = answers == null ? null : answers.get("answer");

        // Extract correct answer from the single correct option
        // Domain invariant: EXPRESSION tasks have exactly one option with isCorrect=true (enforced at publish time)
        var correctOptions = question.options().stream()
                .filter(ExerciseSnapshotV1.OptionSnapshot::isCorrect)
                .toList();

        if (correctOptions.size() != 1) {
            // Violated invariant: zero or multiple correct options in snapshot
            throw new ExpressionContractException(
                    ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                    "Expression question configuration is invalid",
                    "QuestionSnapshot has " + correctOptions.size() + " correct options, expected exactly 1"
            );
        }

        String correctAnswer = correctOptions.get(0).text();
        if (correctAnswer == null || correctAnswer.isBlank()) {
            throw new ExpressionContractException(
                    ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                    "Expression question configuration is invalid",
                    "Correct option text is null or blank"
            );
        }

        // Delegate to ExpressionValidator
        ExpressionValidationRequest request = new ExpressionValidationRequest(correctAnswer, studentAnswer);
        ExpressionValidationResult validationResult;
        try {
            validationResult = expressionValidator.validate(request);
        } catch (ExpressionTechnicalFailureException e) {
            // Правило OQ-17: техническая невозможность проверить ответ не является ошибкой ученика
            // Пробрасываем исключение выше — попытка не будет сохранена, XP не начислятся
            throw e;
        }

        // INVALID_CONTRACT is a configuration error - throw exception, don't save attempt
        if (validationResult.status() == ExpressionValidationStatus.INVALID_CONTRACT) {
            ExpressionContractErrorCode errorCode = validationResult.getContractErrorCode()
                    .orElse(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT);
            throw new ExpressionContractException(
                    errorCode,
                    "Expression question configuration is invalid",
                    validationResult.getDiagnosticInfo().orElse("Unknown contract error")
            );
        }

        // Map validation result to answer check result (preserve status for VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE)
        boolean correct = validationResult.status() == ExpressionValidationStatus.VERIFIED;
        int earnedPoints = correct ? maxPoints : 0;
        
        List<RecommendationDto> recommendations = toRecommendationDtos(validationResult.getRecommendations());

        return new AnswerCheckResult(correct, earnedPoints, validationResult.status(), recommendations);
    }

    // ── EXPRESSION type checking (V2) ────────────────────────────────────

    /**
     * Checks EXPRESSION task in V2 snapshot.
     * Extracts correct answer from the task's correct OptionSnapshot and
     * delegates to ExpressionValidator for mathematical evaluation.
     * Answer key: {@code <taskId>:answer}.
     * Throws ExpressionContractException for INVALID_CONTRACT (configuration errors).
     * Throws ExpressionTechnicalFailureException for COMPUTATION_BUDGET_EXHAUSTED (technical failure, OQ-17).
     */
    private AnswerCheckResult checkExpressionV2ForTask(
            ExerciseSnapshotV2.TaskSnapshot task,
            Map<String, String> answers,
            int maxPoints) {

        String studentAnswer = answers == null ? null : answers.get(task.id() + ":answer");

        // Extract correct answer from the task's correct option
        // Domain invariant: EXPRESSION tasks have exactly one option with isCorrect=true (enforced at publish time)
        var correctOptions = task.options().stream()
                .filter(ExerciseSnapshotV2.OptionSnapshot::isCorrect)
                .toList();

        if (correctOptions.size() != 1) {
            // Violated invariant: zero or multiple correct options in snapshot
            throw new ExpressionContractException(
                    ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                    "Expression task configuration is invalid",
                    "TaskSnapshot has " + correctOptions.size() + " correct options, expected exactly 1"
            );
        }

        String correctAnswer = correctOptions.get(0).text();
        if (correctAnswer == null || correctAnswer.isBlank()) {
            throw new ExpressionContractException(
                    ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                    "Expression task configuration is invalid",
                    "Correct option text is null or blank"
            );
        }

        // Delegate to ExpressionValidator
        ExpressionValidationRequest request = new ExpressionValidationRequest(correctAnswer, studentAnswer);
        ExpressionValidationResult validationResult;
        try {
            validationResult = expressionValidator.validate(request);
        } catch (ExpressionTechnicalFailureException e) {
            // Правило OQ-17: техническая невозможность проверить ответ не является ошибкой ученика
            // Пробрасываем исключение выше — попытка не будет сохранена, XP не начислятся
            throw e;
        }

        // INVALID_CONTRACT is a configuration error - throw exception, don't save attempt
        if (validationResult.status() == ExpressionValidationStatus.INVALID_CONTRACT) {
            ExpressionContractErrorCode errorCode = validationResult.getContractErrorCode()
                    .orElse(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT);
            throw new ExpressionContractException(
                    errorCode,
                    "Expression task configuration is invalid",
                    validationResult.getDiagnosticInfo().orElse("Unknown contract error")
            );
        }

        // Map validation result to answer check result (preserve status for VERIFIED, NOT_VERIFIED, INVALID_SYNTAX, NON_EVALUABLE)
        boolean correct = validationResult.status() == ExpressionValidationStatus.VERIFIED;
        int earnedPoints = correct ? maxPoints : 0;
        
        List<RecommendationDto> recommendations = toRecommendationDtos(validationResult.getRecommendations());

        return new AnswerCheckResult(correct, earnedPoints, validationResult.status(), recommendations);
    }

    // ── Structured types (INPUT, FILL_GAPS, FILL_IN_BLANKS) ──────────────

    private AnswerCheckResult checkStructuredV1(
            ExerciseSnapshotV1.QuestionSnapshot question,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {

        if (question.contentJson() == null || question.contentJson().isBlank()) {
            return new AnswerCheckResult(false, 0);
        }

        try {
            InputQuestionContent content = objectMapper.readValue(question.contentJson(), InputQuestionContent.class);

            if (content.inputs() == null || content.inputs().isEmpty()) {
                return new AnswerCheckResult(false, 0);
            }

            var expectedIds = content.inputs().stream()
                    .map(InputDefinition::id)
                    .collect(java.util.stream.Collectors.toSet());
            var submittedIds = answers == null ? java.util.Collections.emptySet() : answers.keySet();
            if (!expectedIds.equals(submittedIds)) {
                return new AnswerCheckResult(false, 0);
            }

            int correctCount = 0;
            int evaluableCount = 0;

            for (InputDefinition def : content.inputs()) {
                var mode = def.effectiveEvaluationMode();
                if (mode == EvaluationMode.IMMEDIATE || mode == EvaluationMode.DEFERRED) {
                    evaluableCount++;
                    InputAnswerValidator validator = getValidator(def.inputType());
                    if (validator.isCorrect(def, answers.get(def.id()))) {
                        correctCount++;
                    }
                }
            }

            boolean allCorrect = evaluableCount > 0 && correctCount == evaluableCount;
            int earnedPoints = allCorrect ? maxPoints : 0;

            return new AnswerCheckResult(allCorrect, earnedPoints);
        } catch (Exception e) {
            log.warn("Cannot parse contentJson for structured question: {}", question.id(), e);
            return new AnswerCheckResult(false, 0);
        }
    }

    // ── Structured V2 (INPUT, FILL_GAPS, FILL_IN_BLANKS) ─────────────────

    /**
     * Checks ONE structured Task against its own contentJson.
     * Answer keys: {@code <taskId>:<inputId>}.
     */
    private AnswerCheckResult checkStructuredV2ForTask(
            ExerciseSnapshotV2.TaskSnapshot task,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {

        if (task.contentJson() == null || task.contentJson().isBlank()) {
            return new AnswerCheckResult(false, 0);
        }

        try {
            InputQuestionContent content = objectMapper.readValue(task.contentJson(), InputQuestionContent.class);

            if (content.inputs() == null || content.inputs().isEmpty()) {
                return new AnswerCheckResult(false, 0);
            }

            var expectedIds = content.inputs().stream()
                    .map(InputDefinition::id)
                    .collect(java.util.stream.Collectors.toSet());

            // Answer keys for V2 structured task: <taskId>:<inputId>
            String prefix = task.id() + ":";
            var submittedIds = answers == null ? java.util.Collections.emptySet() :
                    answers.keySet().stream()
                            .filter(k -> k.startsWith(prefix))
                            .map(k -> k.substring(prefix.length()))
                            .collect(java.util.stream.Collectors.toSet());

            if (!expectedIds.equals(submittedIds)) {
                return new AnswerCheckResult(false, 0);
            }

            int correctCount = 0;
            int evaluableCount = 0;

            for (InputDefinition def : content.inputs()) {
                var mode = def.effectiveEvaluationMode();
                if (mode == EvaluationMode.IMMEDIATE || mode == EvaluationMode.DEFERRED) {
                    evaluableCount++;
                    InputAnswerValidator validator = getValidator(def.inputType());
                    String answerKey = prefix + def.id();
                    if (validator.isCorrect(def, answers.get(answerKey))) {
                        correctCount++;
                    }
                }
            }

            boolean allCorrect = evaluableCount > 0 && correctCount == evaluableCount;
            int earnedPoints = allCorrect ? maxPoints : 0;

            return new AnswerCheckResult(allCorrect, earnedPoints);
        } catch (Exception e) {
            log.warn("Cannot parse contentJson for structured task: {}", task.id(), e);
            return new AnswerCheckResult(false, 0);
        }
    }

    // ── SENTENCE_BUILDER type checking (V1) ──────────────────────────────

    private AnswerCheckResult checkSentenceBuilderV1(
            ExerciseSnapshotV1.QuestionSnapshot question,
            Map<String, String> answers,
            int maxPoints) {
        // SENTENCE_BUILDER not yet implemented in snapshot flow
        return new AnswerCheckResult(false, 0);
    }

    // ── SENTENCE_BUILDER type checking (V2) ──────────────────────────────

    private AnswerCheckResult checkSentenceBuilderV2ForTask(
            ExerciseSnapshotV2.TaskSnapshot task,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {
        // SENTENCE_BUILDER not yet implemented in snapshot flow
        return new AnswerCheckResult(false, 0);
    }

    // ── Choice types (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE) ────────

    private AnswerCheckResult checkChoiceV1(
            ExerciseSnapshotV1.QuestionSnapshot question,
            Map<String, String> answers,
            int maxPoints) {

        var correctOptions = question.options().stream()
                .filter(ExerciseSnapshotV1.OptionSnapshot::isCorrect)
                .map(ExerciseSnapshotV1.OptionSnapshot::id)
                .collect(Collectors.toSet());

        String studentAnswer = answers == null ? null : answers.get("answer");
        if (studentAnswer == null) {
            return new AnswerCheckResult(false, 0);
        }

        var studentOptions = java.util.Arrays.stream(studentAnswer.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toSet());

        boolean correct = studentOptions.equals(correctOptions);
        int earnedPoints = correct ? maxPoints : 0;

        return new AnswerCheckResult(correct, earnedPoints);
    }

    private AnswerCheckResult checkChoiceV2ForTask(
            ExerciseSnapshotV2.TaskSnapshot task,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {

        var correctOptions = task.options().stream()
                .filter(ExerciseSnapshotV2.OptionSnapshot::isCorrect)
                .map(ExerciseSnapshotV2.OptionSnapshot::id)
                .collect(Collectors.toSet());

        String studentAnswer = answers == null ? null : answers.get(task.id() + ":answer");
        if (studentAnswer == null) {
            return new AnswerCheckResult(false, 0);
        }

        var studentOptions = java.util.Arrays.stream(studentAnswer.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toSet());

        boolean correct = studentOptions.equals(correctOptions);
        int earnedPoints = correct ? maxPoints : 0;

        return new AnswerCheckResult(correct, earnedPoints);
    }

    // ── Simple value types (SHORT_TEXT, NUMBER) ──────────────────────────

    private AnswerCheckResult checkSimpleValueV1(
            ExerciseSnapshotV1.QuestionSnapshot question,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {

        String studentAnswer = answers == null ? null : answers.get("answer");
        if (studentAnswer == null) {
            return new AnswerCheckResult(false, 0);
        }

        var correctOptions = question.options().stream()
                .filter(ExerciseSnapshotV1.OptionSnapshot::isCorrect)
                .toList();

        if (correctOptions.size() != 1) {
            log.warn("Expected exactly one correct option for simple value question, found: {}", correctOptions.size());
            return new AnswerCheckResult(false, 0);
        }

        String correctAnswer = correctOptions.get(0).text();
        if (correctAnswer == null) {
            return new AnswerCheckResult(false, 0);
        }

        boolean correct = correctAnswer.trim().equalsIgnoreCase(studentAnswer.trim());
        int earnedPoints = correct ? maxPoints : 0;

        return new AnswerCheckResult(correct, earnedPoints);
    }

    private AnswerCheckResult checkSimpleValueV2ForTask(
            ExerciseSnapshotV2.TaskSnapshot task,
            QuestionType type,
            Map<String, String> answers,
            int maxPoints) {

        String studentAnswer = answers == null ? null : answers.get(task.id() + ":answer");
        if (studentAnswer == null) {
            return new AnswerCheckResult(false, 0);
        }

        var correctOptions = task.options().stream()
                .filter(ExerciseSnapshotV2.OptionSnapshot::isCorrect)
                .toList();

        if (correctOptions.size() != 1) {
            log.warn("Expected exactly one correct option for simple value task, found: {}", correctOptions.size());
            return new AnswerCheckResult(false, 0);
        }

        String correctAnswer = correctOptions.get(0).text();
        if (correctAnswer == null) {
            return new AnswerCheckResult(false, 0);
        }

        boolean correct = correctAnswer.trim().equalsIgnoreCase(studentAnswer.trim());
        int earnedPoints = correct ? maxPoints : 0;

        return new AnswerCheckResult(correct, earnedPoints);
    }

    // ── Idempotency support methods ──────────────────────────────────────

    /**
     * Atomic INSERT with idempotency key.
     * Returns the new attempt ID, or {@code null} if the key already exists (conflict).
     */
    @SuppressWarnings("SqlResolve")
    private Long insertAttemptWithIdempotency(
            Long studentId,
            Long exerciseReferenceId,
            UUID questionSnapshotId,
            String answerPayload,
            UUID interactionId,
            UUID idempotencyKey) {

        String sql = """
            INSERT INTO student_question_attempts (
                student_profile_id, attempt_source, exercise_reference_id,
                question_snapshot_id, answer_payload, correct, earned_points,
                max_points, answered_at, attempt_type, interaction_id,
                idempotency_key
            ) VALUES (
                ?, 'SNAPSHOT', ?, ?, ?, FALSE, 0,
                0, NOW(), 'LEARNING', ?, ?
            )
            ON CONFLICT (student_profile_id, idempotency_key)
            WHERE attempt_source = 'SNAPSHOT' AND idempotency_key IS NOT NULL
            DO NOTHING
            RETURNING id
            """;

        Object insertedId = entityManager.createNativeQuery(sql)
                .setParameter(1, studentId)
                .setParameter(2, exerciseReferenceId)
                .setParameter(3, questionSnapshotId)
                .setParameter(4, answerPayload)
                .setParameter(5, interactionId)
                .setParameter(6, idempotencyKey)
                .getResultStream()
                .findFirst()
                .orElse(null);
        return insertedId != null ? ((Number) insertedId).longValue() : null;
    }

    private void assertSameIdempotentRequest(
            StudentQuestionAttemptEntity existingAttempt,
            Long exerciseReferenceId,
            UUID questionSnapshotId,
            String requestAnswerPayload) {

        if (!Objects.equals(existingAttempt.getExerciseReferenceId(), exerciseReferenceId)
                || !Objects.equals(existingAttempt.getQuestionSnapshotId(), questionSnapshotId)
                || !Objects.equals(existingAttempt.getAnswerPayload(), requestAnswerPayload)) {
            throw new ConflictException(
                    "Idempotency key already used for a different request",
                    "IDEMPOTENCY_KEY_CONFLICT");
        }
    }

    /**
     * Преобразует рекомендации из RecommendationResult в DTO для клиента.
     */
    private List<RecommendationDto> toRecommendationDtos(RecommendationResult result) {
        if (result == null || !result.hasRecommendations()) {
            return List.of();
        }
        return result.recommendations().stream()
                .map(r -> new RecommendationDto(
                        r.type().name(),
                        r.text(),
                        r.severity().name()))
                .toList();
    }

    private SnapshotAttemptResult toSnapshotAttemptResult(StudentQuestionAttemptEntity attempt) {

        return new SnapshotAttemptResult(
                attempt.getExerciseReferenceId(),
                attempt.getQuestionSnapshotId(),
                attempt.isCorrect(),
                attempt.getEarnedPoints(),
                attempt.getMaxPoints() != null ? attempt.getMaxPoints() : 0,
                attempt.getXpAwarded() != null && attempt.getXpAwarded(),
                toXpGainResult(attempt),
                attempt.getAnsweredAt()
        );
    }

    private XpGainResult toXpGainResult(StudentQuestionAttemptEntity attempt) {
        if (attempt.getXpGainPreviousLevel() == null
                || attempt.getXpGainCurrentLevel() == null
                || attempt.getXpGainLevelUp() == null
                || attempt.getXpGainXpEarned() == null
                || attempt.getXpGainTotalXp() == null) {
            return null;
        }
        return new XpGainResult(
                attempt.getXpGainPreviousLevel(),
                attempt.getXpGainCurrentLevel(),
                attempt.getXpGainLevelUp(),
                attempt.getXpGainXpEarned(),
                attempt.getXpGainTotalXp()
        );
    }

    private String objectMapperValueToString(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot serialize to JSON", e);
        }
    }

    private SnapshotAttemptResult saveAttemptAndAwardXp(
            Long studentId,
            ExerciseReference reference,
            UUID questionSnapshotId,
            boolean correct,
            int earnedPoints,
            int maxPoints,
            List<RecommendationDto> recommendations,
            Map<String, String> answers,
            UUID idempotencyKey) {

        // 1. Lock StudentProfile FIRST — PESSIMISTIC_WRITE
        StudentProfileEntity studentProfile = studentProfileRepository
                .findByUserIdForUpdate(studentId)
                .orElseThrow(() -> new NotFoundException(
                        "StudentProfile not found for user: " + studentId));

        // 2. Prepare answer payload JSON
        String answerPayload = objectMapperValueToString(answers);
        Instant now = Instant.now();
        UUID interactionId = UUID.randomUUID();
        Long exerciseReferenceId = reference.getId();

        // 3. Atomic INSERT with idempotency key
        Long attemptId = insertAttemptWithIdempotency(
                studentId, exerciseReferenceId, questionSnapshotId,
                answerPayload, interactionId, idempotencyKey
        );

        // 4. Conflict (loser) — return the cached result, no XP, no new attempt
        if (attemptId == null) {
            return handleIdempotencyConflict(
                    studentId, idempotencyKey, exerciseReferenceId, questionSnapshotId, answerPayload);
        }

        // 5. WINNER — fresh insert, proceed with full processing
        boolean alreadySolved = attemptRepository
                .existsByStudentProfileIdAndExerciseReferenceIdAndQuestionSnapshotIdAndAttemptSourceAndCorrectTrue(
                        studentId, exerciseReferenceId, questionSnapshotId, AttemptSource.SNAPSHOT);

        int earnedPointsFinal = correct && !alreadySolved ? earnedPoints : 0;

        boolean xpAwarded = false;
        XpGainResult xpGainResult = null;

        if (correct && !alreadySolved && earnedPoints > 0) {
            xpGainResult = xpService.addXp(studentProfile, earnedPoints);
            xpAwarded = true;
            log.info("XP awarded for first correct Snapshot attempt: student={}, exerciseReference={}, questionSnapshot={}, points={}",
                    studentId, reference.getId(), questionSnapshotId, earnedPoints);
        }

        updateAttemptWithResult(
                attemptId, correct, earnedPointsFinal, maxPoints,
                xpAwarded, xpGainResult, now
        );

        entityManager.flush();

        return new SnapshotAttemptResult(
                reference.getId(),
                questionSnapshotId,
                correct,
                earnedPointsFinal,
                maxPoints,
                xpAwarded,
                xpGainResult,
                now,
                recommendations
        );
    }

    private SnapshotAttemptResult handleIdempotencyConflict(
            Long studentId,
            UUID idempotencyKey,
            Long exerciseReferenceId,
            UUID questionSnapshotId,
            String answerPayload) {

        StudentQuestionAttemptEntity existingAttempt = attemptRepository
                .findByIdempotencyKeyAndStudentProfileId(idempotencyKey, studentId)
                .orElseThrow(() -> new IllegalStateException("Idempotency conflict but attempt not found"));

        return toSnapshotAttemptResult(existingAttempt);
    }

    @SuppressWarnings("SqlResolve")
    private void updateAttemptWithResult(
            Long attemptId,
            boolean correct,
            int earnedPoints,
            int maxPoints,
            boolean xpAwarded,
            XpGainResult xpGainResult,
            Instant answeredAt) {

        String sql = """
            UPDATE student_question_attempts
            SET correct = ?,
                earned_points = ?,
                max_points = ?,
                xp_awarded = ?,
                xp_gain_previous_level = ?,
                xp_gain_current_level = ?,
                xp_gain_level_up = ?,
                xp_gain_xp_earned = ?,
                xp_gain_total_xp = ?,
                answered_at = ?
            WHERE id = ?
            """;

        entityManager.createNativeQuery(sql)
                .setParameter(1, correct)
                .setParameter(2, earnedPoints)
                .setParameter(3, maxPoints)
                .setParameter(4, xpAwarded)
                .setParameter(5, xpGainResult != null ? xpGainResult.previousLevel() : null)
                .setParameter(6, xpGainResult != null ? xpGainResult.currentLevel() : null)
                .setParameter(7, xpGainResult != null ? xpGainResult.levelUp() : null)
                .setParameter(8, xpGainResult != null ? xpGainResult.xpEarned() : null)
                .setParameter(9, xpGainResult != null ? xpGainResult.totalXp() : null)
                .setParameter(10, answeredAt)
                .setParameter(11, attemptId)
                .executeUpdate();
    }

    // ── Inner classes ────────────────────────────────────────────────────

    private record AnswerCheckResult(
            boolean correct,
            int earnedPoints,
            ExpressionValidationStatus validationStatus,
            List<RecommendationDto> recommendations
    ) {
        // Backward compatibility constructor for non-EXPRESSION types
        private AnswerCheckResult(boolean correct, int earnedPoints) {
            this(correct, earnedPoints, ExpressionValidationStatus.NOT_VERIFIED, List.of());
        }
        
        // Backward compatibility constructor for EXPRESSION without recommendations
        private AnswerCheckResult(boolean correct, int earnedPoints, ExpressionValidationStatus validationStatus) {
            this(correct, earnedPoints, validationStatus, List.of());
        }
    }

    private InputAnswerValidator getValidator(InputType inputType) {
        return validators.stream()
                .filter(v -> v.supportedType() == inputType)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("No validator for input type: " + inputType));
    }
}
