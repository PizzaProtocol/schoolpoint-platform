package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionAttemptResponse;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.validation.input.InputAnswerValidator;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

/**
 * Student-поток INPUT/FILL_GAPS-вопросов: выдача вопроса и проверка ответа.
 *
 * <p>Правила:
 * <ul>
 *   <li>Отвечать можно только на PUBLISHED версию; студент отвечает на ту версию,
 *       которая ему выдана (questionVersionId).</li>
 *   <li>Ключи запроса должны точно совпадать с id полей вопроса (лишний/пропущенный → 400).</li>
 *   <li>Каждое поле проверяется независимо своим {@link InputAnswerValidator}.</li>
 *   <li>Баллы: {@code round(points * correctInputs / totalInputs)}.</li>
 *   <li>Попытка сохраняется с полным снапшотом evaluation contract (контент + правильные
 *       ответы + параметры проверки), поэтому публикация новой версии не меняет
 *       результат старых попыток.</li>
 *   <li>Идентификатор студента получается из {@link CurrentUserProvider} —
 *       подделка studentId невозможна.</li>
 * </ul>
 */
@Slf4j
@Service
public class InputQuestionAnswerService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final QuestionAttemptRepository attemptRepository;
    private final ObjectMapper objectMapper;
    private final CurrentUserProvider currentUserProvider;
    private final QuestionAuthorizationService authorizationService;
    private final AnswerFeedbackModePolicy feedbackPolicy;
    private final StudentAssignmentCompletionService completionService;
    private final Map<InputType, InputAnswerValidator> validatorsByType;

    public InputQuestionAnswerService(AssessmentQuestionRepository questionRepository,
                                      QuestionVersionRepository questionVersionRepository,
                                      QuestionAttemptRepository attemptRepository,
                                      ObjectMapper objectMapper,
                                      CurrentUserProvider currentUserProvider,
                                      QuestionAuthorizationService authorizationService,
                                      AnswerFeedbackModePolicy feedbackPolicy,
                                      StudentAssignmentCompletionService completionService,
                                      List<InputAnswerValidator> answerValidators) {
        this.questionRepository = questionRepository;
        this.questionVersionRepository = questionVersionRepository;
        this.attemptRepository = attemptRepository;
        this.objectMapper = objectMapper;
        this.currentUserProvider = currentUserProvider;
        this.authorizationService = authorizationService;
        this.feedbackPolicy = feedbackPolicy;
        this.completionService = completionService;
        this.validatorsByType = answerValidators.stream()
                .collect(Collectors.toUnmodifiableMap(
                        InputAnswerValidator::supportedType, Function.identity()));
    }

    @Transactional(readOnly = true)
    public StudentInputQuestionResponse getStudentQuestion(UUID questionId) {
        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found"));
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        QuestionVersionEntity published = question.getPublishedVersion()
                .orElseThrow(() -> new NotFoundException("Question has no published version"));
        if (published.getQuestionType() != QuestionType.INPUT
                && published.getQuestionType() != QuestionType.FILL_GAPS) {
            throw new BusinessException("Only INPUT and FILL_GAPS questions can be viewed through this endpoint");
        }

        authorizationService.assertCanView(questionId);

        InputQuestionContent content = parseContentForStudent(published);

        // Completion of the whole assigned work — computed by the server from the
        // execution records, never taken from the request.
        boolean assignmentCompleted = completionService.isCompleted(
                exerciseIdOf(question), currentUserProvider.getCurrentUserId());

        return new StudentInputQuestionResponse(
                published.getId(),
                published.getQuestionText(),
                content.content(),
                content.inputs().stream()
                        .map(d -> new StudentInputDefinition(
                                d.id(), d.inputType(), d.effectiveEvaluationMode()))
                        .toList(),
                published.getPoints(),
                published.getAnswerFeedbackMode(),
                assignmentCompleted,
                feedbackPolicy.discloseExplanation(
                        published.getExplanation(), published.getAnswerFeedbackMode(), assignmentCompleted)
        );
    }

    /**
     * The exercise that owns the question — the work container of the student flow.
     * A question without an exercise is rejected earlier by
     * {@link QuestionAuthorizationService#assertCanView(java.util.UUID)}.
     */
    private Long exerciseIdOf(QuestionEntity question) {
        return question.getExercise() != null ? question.getExercise().getId() : null;
    }

    @Transactional
    public InputAnswerResult submitAnswer(SubmitInputAnswerRequest request) {
        Long studentId = currentUserProvider.getCurrentUserId();

        QuestionVersionEntity version = questionVersionRepository
                .findByIdWithQuestion(request.questionVersionId())
                .orElseThrow(() -> new NotFoundException("Question version not found"));

        if (version.getStatus() != QuestionStatus.PUBLISHED) {
            throw new ConflictException(
                    "Only PUBLISHED question versions can be answered, but status is " + version.getStatus(),
                    "VERSION_NOT_PUBLISHED");
        }
        if (version.getQuestionType() != QuestionType.INPUT
                && version.getQuestionType() != QuestionType.FILL_GAPS) {
            throw new BusinessException("Only INPUT and FILL_GAPS questions can be answered through this endpoint");
        }

        QuestionEntity question = version.getQuestion();
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        authorizationService.assertCanSubmit(version.getId());

        InputQuestionContent content = parseContentForStudent(version);

        if (content.inputs() == null || content.inputs().isEmpty()) {
            throw new BusinessException("Question contains no interactive inputs to evaluate");
        }

        // 1. Evaluate each input — NO_EVALUATION inputs are NOT_EVALUATED, IMMEDIATE/DEFERRED are CORRECT/INCORRECT
        Map<String, InputEvaluationStatus> rawStatuses = evaluateAnswers(content, request.answers());

        // 2. Calculate aggregate score from IMMEDIATE + DEFERRED inputs only
        int evaluableInputs = 0;
        int correctCount = 0;

        for (InputDefinition definition : content.inputs()) {
            EvaluationMode mode = definition.effectiveEvaluationMode();
            if (mode == EvaluationMode.IMMEDIATE || mode == EvaluationMode.DEFERRED) {
                evaluableInputs++;
                if (rawStatuses.get(definition.id()) == InputEvaluationStatus.CORRECT) {
                    correctCount++;
                }
            }
        }

        boolean allCorrect = evaluableInputs > 0 && correctCount == evaluableInputs;
        int earnedPoints = evaluableInputs > 0
                ? score(version.getPoints(), correctCount, evaluableInputs)
                : 0;

        // 3. Determine if any evaluation actually happened
        boolean hasEvaluatedInput = content.inputs().stream()
                .anyMatch(d -> d.effectiveEvaluationMode() == EvaluationMode.IMMEDIATE
                        || d.effectiveEvaluationMode() == EvaluationMode.DEFERRED);
        QuestionEvaluationStatus evaluationStatus = hasEvaluatedInput
                ? QuestionEvaluationStatus.EVALUATED
                : QuestionEvaluationStatus.NOT_EVALUATED;

        // 4. Determine attempt scores: null for all-NO_EVALUATION, real scores otherwise
        Boolean attemptCorrect = hasEvaluatedInput ? allCorrect : null;
        Integer attemptPoints = hasEvaluatedInput ? earnedPoints : null;

        // 5. Persist attempt with real score (null for all-NO_EVALUATION)
        QuestionAttemptEntity attempt = new QuestionAttemptEntity(
                studentId,
                version.getId(),
                writeJson(request.answers()),
                version.getContentJson(),
                attemptCorrect,
                attemptPoints
        );
        attemptRepository.save(attempt);

        // 6. Completion of the whole assigned work — recomputed AFTER the attempt is
        // persisted, so the answer that finishes the work immediately carries the
        // confirmed completion state to the student.
        boolean assignmentCompleted = completionService.isCompleted(
                exerciseIdOf(question), studentId);

        // 7. Build real result (full evaluation data)
        InputAnswerResult realResult = new InputAnswerResult(
                version.getId(),
                evaluationStatus,
                rawStatuses,
                attemptCorrect,
                attemptPoints,
                version.getPoints(),
                assignmentCompleted,
                version.getExplanation()
        );

        // 8. Apply feedback policy — masks response for CREATOR_ONLY and for
        // AFTER_COMPLETION until the whole work is completed
        InputAnswerResult studentResult = feedbackPolicy.applyPolicy(
                realResult, version.getAnswerFeedbackMode(), assignmentCompleted);

        log.debug("Student {} answered {} question version {}: {}/{} correct, {} points, status={}, feedback={}, assignmentCompleted={}",
                studentId, version.getQuestionType(), version.getId(), correctCount, evaluableInputs,
                earnedPoints, evaluationStatus, version.getAnswerFeedbackMode(), assignmentCompleted);

        return studentResult;
    }

    /**
     * Evaluate answers for each input. NO_EVALUATION inputs are immediately marked
     * as NOT_EVALUATED without invoking the validator (avoids NPE on empty correctAnswers).
     */
    private Map<String, InputEvaluationStatus> evaluateAnswers(
            InputQuestionContent content, Map<String, String> answers) {
        Set<String> expectedIds = content.inputs().stream()
                .map(InputDefinition::id)
                .collect(Collectors.toSet());
        Set<String> submittedIds = answers.keySet();

        if (!expectedIds.equals(submittedIds)) {
            throw new BusinessException(
                    "Submitted input ids must exactly match question input ids. "
                            + "Expected: " + expectedIds + ", submitted: " + submittedIds);
        }

        Map<String, InputEvaluationStatus> results = new LinkedHashMap<>();
        for (InputDefinition definition : content.inputs()) {
            EvaluationMode mode = definition.effectiveEvaluationMode();

            // CRITICAL: NO_EVALUATION bypasses the evaluator entirely
            if (mode == EvaluationMode.NO_EVALUATION) {
                results.put(definition.id(), InputEvaluationStatus.NOT_EVALUATED);
                continue;
            }

            // IMMEDIATE and DEFERRED: run the validator
            InputAnswerValidator validator = validatorsByType.get(definition.inputType());
            if (validator == null) {
                throw new IllegalStateException(
                        "No validator registered for input type " + definition.inputType());
            }
            boolean correct = validator.isCorrect(definition, answers.get(definition.id()));
            results.put(definition.id(), correct ? InputEvaluationStatus.CORRECT : InputEvaluationStatus.INCORRECT);
        }
        return results;
    }

    public InputQuestionContent parseContentForStudent(QuestionVersionEntity version) {
        if (version.getContentJson() == null || version.getContentJson().isBlank()) {
            throw new BusinessException(
                    "Structured question version (type=" + version.getQuestionType()
                            + ") has no content_json: " + version.getId());
        }
        try {
            return objectMapper.readValue(version.getContentJson(), InputQuestionContent.class);
        } catch (JsonProcessingException e) {
            throw new BusinessException(
                    "Cannot parse content_json of question version " + version.getId(), e);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize answer payload", e);
        }
    }

    /**
     * Начисление баллов: {@code round(points * correctInputs / totalInputs)}.
     */
    static int score(int points, int correctCount, int totalInputs) {
        if (points <= 0 || totalInputs <= 0) {
            return 0;
        }
        return (int) Math.round((double) points * correctCount / totalInputs);
    }

    // ── Teacher attempt viewing ─────────────────────────────────────────

    /**
     * Returns all attempts for a given question, visible only to the question creator.
     */
    @Transactional(readOnly = true)
    public List<QuestionAttemptResponse> getQuestionAttempts(UUID questionId) {
        Long currentUserId = currentUserProvider.getCurrentUserId();

        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found"));

        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        // Object-level authorization: only the question creator can view attempts
        if (!question.getCreatedBy().equals(currentUserId)) {
            throw new ru.ildar.schoolpoint.authorization.exception.AccessDeniedException(
                    "Only the question creator can view student attempts");
        }

        List<QuestionAttemptEntity> attempts = attemptRepository.findByQuestionId(questionId);

        return attempts.stream()
                .map(attempt -> new QuestionAttemptResponse(
                        attempt.getId(),
                        attempt.getQuestionVersionId(),
                        attempt.getStudentId(),
                        resolveStudentName(attempt.getStudentId()),
                        parseAnswerJson(attempt.getAnswerJson()),
                        parseSnapshotInputStatuses(attempt.getSnapshotJson()),
                        attempt.getCorrect(),
                        attempt.getEarnedPoints(),
                        resolveMaxPoints(attempt.getQuestionVersionId()),
                        attempt.getCreatedAt()
                ))
                .toList();
    }

    private String resolveStudentName(Long studentId) {
        // TODO: resolve from user service — for now return the ID as string
        return "Student #" + studentId;
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> parseAnswerJson(String answerJson) {
        try {
            return objectMapper.readValue(answerJson, Map.class);
        } catch (JsonProcessingException e) {
            return Map.of();
        }
    }

    private Map<String, InputEvaluationStatus> parseSnapshotInputStatuses(String snapshotJson) {
        // The snapshot contains the evaluation contract (content + correct answers + settings),
        // not the per-input evaluation statuses. For a complete teacher view,
        // we would need to re-evaluate against the snapshot. For now, return empty map.
        return Map.of();
    }

    private int resolveMaxPoints(UUID questionVersionId) {
        return questionVersionRepository.findById(questionVersionId)
                .map(QuestionVersionEntity::getPoints)
                .orElse(0);
    }
}
