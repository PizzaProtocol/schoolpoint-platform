package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.RecommendationDto;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationResult;
import ru.ildar.schoolpoint.assessment.application.dto.StudentSimpleValueQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.exception.ExpressionContractException;
import ru.ildar.schoolpoint.assessment.application.exception.ExpressionRequestException;
import ru.ildar.schoolpoint.assessment.application.exception.ExpressionTechnicalFailureException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionPublicErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationRequest;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationResult;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationStatus;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidator;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.assessment.domain.TaskEntity;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

/**
 * Student-поток для вопросов типа EXPRESSION: выдача вопроса и проверка ответа.
 *
 * <p>Интеграционный контракт: {@code docs/audit/expression-backend-integration-contract.md} (§3, §5–§7).
 * Математическая проверка выполняется единственным вызовом {@link ExpressionValidator#validate};
 * {@code InputContractValidator} вызывается внутри реализации валидатора и здесь не вызывается.
 */
@Slf4j
@Service
public class ExpressionQuestionAnswerService {

    private static final String ANSWER_KEY = "answer";

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final QuestionAttemptRepository attemptRepository;
    private final ObjectMapper objectMapper;
    private final CurrentUserProvider currentUserProvider;
    private final QuestionAuthorizationService authorizationService;
    private final AnswerFeedbackModePolicy feedbackPolicy;
    private final StudentAssignmentCompletionService completionService;
    private final ExpressionValidator expressionValidator;

    public ExpressionQuestionAnswerService(
            AssessmentQuestionRepository questionRepository,
            QuestionVersionRepository questionVersionRepository,
            QuestionAttemptRepository attemptRepository,
            ObjectMapper objectMapper,
            CurrentUserProvider currentUserProvider,
            QuestionAuthorizationService authorizationService,
            AnswerFeedbackModePolicy feedbackPolicy,
            StudentAssignmentCompletionService completionService,
            ExpressionValidator expressionValidator) {

        this.questionRepository = questionRepository;
        this.questionVersionRepository = questionVersionRepository;
        this.attemptRepository = attemptRepository;
        this.objectMapper = objectMapper;
        this.currentUserProvider = currentUserProvider;
        this.authorizationService = authorizationService;
        this.feedbackPolicy = feedbackPolicy;
        this.completionService = completionService;
        this.expressionValidator = expressionValidator;
    }

    @Transactional(readOnly = true)
    public StudentSimpleValueQuestionResponse getStudentQuestion(UUID questionId) {
        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found"));
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        QuestionVersionEntity published = question.getPublishedVersion()
                .orElseThrow(() -> new NotFoundException("Question has no published version"));

        if (published.getQuestionType() != QuestionType.EXPRESSION) {
            throw new BusinessException("Only EXPRESSION questions can be viewed through this endpoint");
        }

        authorizationService.assertCanView(questionId);

        TaskEntity primaryTask = published.primaryTask()
                .orElseThrow(() -> new BusinessException("Question version has no primary task"));
        if (primaryTask.getTaskType() != QuestionType.EXPRESSION) {
            throw new BusinessException("Task type mismatch: expected EXPRESSION, got " + primaryTask.getTaskType());
        }

        boolean assignmentCompleted = completionService.isCompleted(
                exerciseIdOf(question), currentUserProvider.getCurrentUserId());

        return new StudentSimpleValueQuestionResponse(
                published.getId(),
                primaryTask.getContent(),
                QuestionType.EXPRESSION,
                published.getPoints(),
                published.getAnswerFeedbackMode(),
                assignmentCompleted,
                feedbackPolicy.discloseExplanation(
                        primaryTask.getGeneralExplanation(), published.getAnswerFeedbackMode(), assignmentCompleted)
        );
    }

    @Transactional
    public InputAnswerResult submitAnswer(SubmitInputAnswerRequest request) {
        Long studentId = currentUserProvider.getCurrentUserId();

        QuestionVersionEntity version = questionVersionRepository
                .findByIdWithQuestionAndOptions(request.questionVersionId())
                .orElseThrow(() -> new NotFoundException("Question version not found"));

        if (version.getStatus() != QuestionStatus.PUBLISHED) {
            throw new ConflictException(
                    "Only PUBLISHED question versions can be answered, but status is " + version.getStatus(),
                    "VERSION_NOT_PUBLISHED");
        }
        if (version.getQuestionType() != QuestionType.EXPRESSION) {
            throw new BusinessException("Only EXPRESSION questions can be answered through this endpoint");
        }

        QuestionEntity question = version.getQuestion();
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        authorizationService.assertCanSubmit(version.getId());

        TaskEntity primaryTask = version.primaryTask()
                .orElseThrow(() -> new BusinessException("Question version has no primary task"));
        if (primaryTask.getTaskType() != QuestionType.EXPRESSION) {
            throw new BusinessException("Task type mismatch: expected EXPRESSION, got " + primaryTask.getTaskType());
        }

        String correctAnswer = extractCorrectAnswer(primaryTask);
        Map<String, String> answers = request.answers();
        String studentAnswer = answers == null ? null : answers.get(ANSWER_KEY);

        // Единственный вызов валидатора: он же проверяет входной контракт.
        ExpressionValidationResult validationResult;
        try {
            validationResult = expressionValidator.validate(
                    new ExpressionValidationRequest(correctAnswer, studentAnswer));
        } catch (ExpressionTechnicalFailureException e) {
            // Правило OQ-17: техническая невозможность проверить ответ не является ошибкой ученика
            // Не создаём попытку, не начисляем баллы/XP, не меняем прогресс
            // Возвращаем статус "проверка временно недоступна" с корректным publicErrorCode
            boolean assignmentCompleted = completionService.isCompleted(
                    exerciseIdOf(question), studentId);
            
            // validationResult not available when exception thrown - no recommendations
            List<RecommendationDto> recommendations = List.of();
            
            InputAnswerResult realResult = new InputAnswerResult(
                    version.getId(),
                    QuestionEvaluationStatus.NOT_EVALUATED,
                    Map.of(ANSWER_KEY, InputEvaluationStatus.NOT_EVALUATED),
                    null, // correct = null (не оценено)
                    null, // earnedPoints = null (не начислено)
                    version.getPoints(),
                    assignmentCompleted,
                    null, // explanation скрыто
                    "CHECK_TEMPORARILY_UNAVAILABLE", // publicErrorCode для клиента
                    recommendations
            );

            log.warn("Expression check temporarily unavailable for student {} on question version {}: {}",
                    studentId, version.getId(), e.getDiagnosticInfo());

            return feedbackPolicy.applyPolicy(
                    realResult, version.getAnswerFeedbackMode(), assignmentCompleted);
        }

        // Обработка TECHNICAL_FAILURE, если валидатор вернёт статус вместо исключения
        // (OQ-17: техническая невозможность — не ошибка ученика, попытка не сохраняется)
        if (validationResult.status() == ExpressionValidationStatus.TECHNICAL_FAILURE) {
            boolean assignmentCompleted = completionService.isCompleted(
                    exerciseIdOf(question), studentId);
            
            List<RecommendationDto> recommendations = toRecommendationDtos(validationResult.getRecommendations());
            
            InputAnswerResult realResult = new InputAnswerResult(
                    version.getId(),
                    QuestionEvaluationStatus.NOT_EVALUATED,
                    Map.of(ANSWER_KEY, InputEvaluationStatus.NOT_EVALUATED),
                    null, // correct = null (не оценено)
                    null, // earnedPoints = null (не начислено)
                    version.getPoints(),
                    assignmentCompleted,
                    null, // explanation скрыто
                    "CHECK_TEMPORARILY_UNAVAILABLE", // publicErrorCode для клиента
                    recommendations
            );

            log.warn("Expression check technical failure for student {} on question version {}: {}",
                    studentId, version.getId(), validationResult.getDiagnosticInfo().orElse("no diagnostic info"));

            return feedbackPolicy.applyPolicy(
                    realResult, version.getAnswerFeedbackMode(), assignmentCompleted);
        }

        if (validationResult.status() == ExpressionValidationStatus.INVALID_CONTRACT) {
            throwContractError(validationResult);
        }

        EvaluationOutcome outcome = toOutcome(validationResult);
        int earnedPoints = outcome.correct() ? version.getPoints() : 0;

        QuestionAttemptEntity attempt = new QuestionAttemptEntity(
                studentId,
                version.getId(),
                writeJson(answers == null ? Map.of() : answers),
                buildAttemptSnapshot(primaryTask, correctAnswer),
                outcome.correct(),
                earnedPoints
        );
        attemptRepository.save(attempt);

        boolean assignmentCompleted = completionService.isCompleted(
                exerciseIdOf(question), studentId);

        List<RecommendationDto> recommendations = toRecommendationDtos(validationResult.getRecommendations());
        
        InputAnswerResult realResult = new InputAnswerResult(
                version.getId(),
                QuestionEvaluationStatus.EVALUATED,
                Map.of(ANSWER_KEY, outcome.inputStatus()),
                outcome.correct(),
                earnedPoints,
                version.getPoints(),
                assignmentCompleted,
                primaryTask.getGeneralExplanation(),
                publicErrorCode(validationResult),
                recommendations
        );

        InputAnswerResult studentResult = feedbackPolicy.applyPolicy(
                realResult, version.getAnswerFeedbackMode(), assignmentCompleted);

        log.debug("Student {} answered EXPRESSION question version {}: status={}, publicErrorCode={}, feedback={}, assignmentCompleted={}",
                studentId, version.getId(), validationResult.status(), realResult.publicErrorCode(),
                version.getAnswerFeedbackMode(), assignmentCompleted);

        return studentResult;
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

    private EvaluationOutcome toOutcome(ExpressionValidationResult result) {

        return switch (result.status()) {
            case VERIFIED -> new EvaluationOutcome(InputEvaluationStatus.CORRECT, true);
            case NOT_VERIFIED -> new EvaluationOutcome(InputEvaluationStatus.INCORRECT, false);
            case INVALID_SYNTAX -> new EvaluationOutcome(InputEvaluationStatus.INVALID_SYNTAX, false);
            case NON_EVALUABLE -> new EvaluationOutcome(InputEvaluationStatus.NON_EVALUABLE, false);
            case TECHNICAL_FAILURE, INVALID_CONTRACT ->
                    throw new IllegalStateException(
                            "Status " + result.status() + " must be handled before outcome mapping, got: " + result.status());
        };
    }

    private String publicErrorCode(ExpressionValidationResult result) {

        ExpressionPublicErrorCode publicCode = result.getStudentErrorCode()
                .map(ExpressionPublicErrorCode::fromStudentErrorCode)
                .orElse(null);
        return publicCode == null ? null : publicCode.name();
    }

    private void throwContractError(ExpressionValidationResult result) {
        ExpressionContractErrorCode code = result.getContractErrorCode()
                .orElseThrow(() -> new IllegalStateException("INVALID_CONTRACT without contractErrorCode"));
        String diagnosticInfo = result.getDiagnosticInfo().orElse(null);

        switch (code) {
            case MISSING_STUDENT_ANSWER -> throw new ExpressionRequestException(
                    code, "Student answer is missing", diagnosticInfo);
            case MISSING_CORRECT_ANSWER, INVALID_CANONICAL_FORMAT, CORRECT_ANSWER_TOO_LONG ->
                    throw new ExpressionContractException(
                            code, "Expression question configuration is invalid", diagnosticInfo);
            case COMPUTATION_BUDGET_EXHAUSTED ->
                    throw new ExpressionContractException(
                            code, "Expression question temporarily unavailable: computation budget exhausted on reference answer", diagnosticInfo);
        }
    }

    private String extractCorrectAnswer(TaskEntity task) {
        List<QuestionOptionEntity> correctOptions = task.getOptions().stream()
                .filter(QuestionOptionEntity::isCorrect)
                .toList();

        if (correctOptions.size() != 1) {
            throw new BusinessException("Task must have exactly one correct answer, but has " + correctOptions.size());
        }
        String text = correctOptions.get(0).getText();
        if (text == null) {
            throw new BusinessException("Correct answer text is null");
        }
        return text;
    }

    /**
     * Локальный payload для сохранения попытки; не является частью Snapshot evaluator
     * и не добавляет EXPRESSION в Snapshot Flow.
     */
    private String buildAttemptSnapshot(TaskEntity task, String correctAnswer) {
        try {
            return objectMapper.writeValueAsString(Map.of(
                    "questionType", QuestionType.EXPRESSION.name(),
                    "taskId", task.getId().toString(),
                    "correctAnswer", correctAnswer
            ));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize attempt snapshot", e);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize answer payload", e);
        }
    }

    private Long exerciseIdOf(QuestionEntity question) {
        return question.getExercise() != null ? question.getExercise().getId() : null;
    }

    private record EvaluationOutcome(InputEvaluationStatus inputStatus, boolean correct) {
    }
}
