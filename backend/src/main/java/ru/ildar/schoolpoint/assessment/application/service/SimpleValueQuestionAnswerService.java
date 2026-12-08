package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.StudentSimpleValueQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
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
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.TaskEntity;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

/**
 * Student-поток для вопросов простых типов (SHORT_TEXT, NUMBER): выдача вопроса и проверка ответа.
 *
 * <p>Правила:
 * <ul>
 *   <li>Отвечать можно только на PUBLISHED версию.</li>
 *   <li>Правильный ответ хранится в QuestionOption соответствующего Task (position = 1).</li>
 *   <li>Использует существующие валидаторы: {@link InputAnswerValidator} для TEXT и NUMBER.</li>
 *   <li>Баллы: все или ничего (1 поле → 100% или 0%).</li>
 *   <li>Попытка сохраняется с полным снапшотом evaluation contract.</li>
 * </ul>
 */
@Slf4j
@Service
public class SimpleValueQuestionAnswerService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final QuestionAttemptRepository attemptRepository;
    private final ObjectMapper objectMapper;
    private final CurrentUserProvider currentUserProvider;
    private final QuestionAuthorizationService authorizationService;
    private final AnswerFeedbackModePolicy feedbackPolicy;
    private final StudentAssignmentCompletionService completionService;
    private final InputAnswerValidator textValidator;
    private final InputAnswerValidator numberValidator;

    public SimpleValueQuestionAnswerService(
            AssessmentQuestionRepository questionRepository,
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

        this.textValidator = findValidator(answerValidators, InputType.TEXT);
        this.numberValidator = findValidator(answerValidators, InputType.NUMBER);
    }

    private static InputAnswerValidator findValidator(List<InputAnswerValidator> validators, InputType type) {
        return validators.stream()
                .filter(v -> v.supportedType() == type)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("No validator registered for input type " + type));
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

        QuestionType type = published.getQuestionType();
        if (type != QuestionType.SHORT_TEXT && type != QuestionType.NUMBER) {
            throw new BusinessException("Only SHORT_TEXT and NUMBER questions can be viewed through this endpoint");
        }

        authorizationService.assertCanView(questionId);

        TaskEntity primaryTask = published.primaryTask()
                .orElseThrow(() -> new BusinessException("Question version has no primary task"));

        // Verify task type matches question type
        if (primaryTask.getTaskType() != type) {
            throw new BusinessException("Task type mismatch: expected " + type + ", got " + primaryTask.getTaskType());
        }

        String correctAnswer = extractCorrectAnswer(primaryTask);
        if (correctAnswer == null) {
            throw new BusinessException("Question has no correct answer configured");
        }

        // Use Task content and generalExplanation as the source of truth
        String questionText = primaryTask.getContent();
        String generalExplanation = primaryTask.getGeneralExplanation();

        // Completion of the whole assigned work — computed by the server from the
        // execution records, never taken from the request.
        boolean assignmentCompleted = completionService.isCompleted(
                exerciseIdOf(question), currentUserProvider.getCurrentUserId());

        return new StudentSimpleValueQuestionResponse(
                published.getId(),
                questionText,
                type,
                published.getPoints(),
                published.getAnswerFeedbackMode(),
                assignmentCompleted,
                feedbackPolicy.discloseExplanation(
                        generalExplanation, published.getAnswerFeedbackMode(), assignmentCompleted)
        );
    }

    /**
     * The exercise that owns the question — the work container of the student flow.
     */
    private Long exerciseIdOf(QuestionEntity question) {
        return question.getExercise() != null ? question.getExercise().getId() : null;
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

        QuestionType type = version.getQuestionType();
        if (type != QuestionType.SHORT_TEXT && type != QuestionType.NUMBER) {
            throw new BusinessException("Only SHORT_TEXT and NUMBER questions can be answered through this endpoint");
        }

        QuestionEntity question = version.getQuestion();
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        authorizationService.assertCanSubmit(version.getId());

        // Get the primary task (position = 1) which holds the correct answer
        TaskEntity primaryTask = version.primaryTask()
                .orElseThrow(() -> new BusinessException("Question version has no primary task"));

        // Verify task type matches question type
        if (primaryTask.getTaskType() != type) {
            throw new BusinessException("Task type mismatch: expected " + type + ", got " + primaryTask.getTaskType());
        }

        String correctAnswer = extractCorrectAnswer(primaryTask);
        if (correctAnswer == null) {
            throw new BusinessException("Question has no correct answer configured");
        }

        // Use Task generalExplanation as the source of truth
        String generalExplanation = primaryTask.getGeneralExplanation();

        // Validate answer format: exactly one key "answer"
        Map<String, String> answers = request.answers();
        if (answers == null || answers.size() != 1 || !answers.containsKey("answer")) {
            throw new BusinessException("Answer must contain exactly one key 'answer'");
        }

        String studentAnswer = answers.get("answer");

        // Build InputDefinition for the validator
        InputDefinition definition = buildDefinition(type, correctAnswer);

        // Evaluate
        InputAnswerValidator validator = getValidator(type);
        boolean correct = validator.isCorrect(definition, studentAnswer);

        int earnedPoints = correct ? version.getPoints() : 0;

        // For simple value types, evaluation is always IMMEDIATE
        QuestionEvaluationStatus evaluationStatus = QuestionEvaluationStatus.EVALUATED;
        Map<String, InputEvaluationStatus> inputStatuses = Collections.singletonMap(
                "answer", correct ? InputEvaluationStatus.CORRECT : InputEvaluationStatus.INCORRECT
        );

        // Persist attempt with snapshot (the correct answer + validation config)
        String snapshotJson = buildSnapshotJson(version, type, correctAnswer, definition, primaryTask);
        QuestionAttemptEntity attempt = new QuestionAttemptEntity(
                studentId,
                version.getId(),
                writeJson(answers),
                snapshotJson,
                correct,
                earnedPoints
        );
        attemptRepository.save(attempt);

        // Completion of the whole assigned work — recomputed AFTER the attempt is persisted
        boolean assignmentCompleted = completionService.isCompleted(
                exerciseIdOf(question), studentId);

        // Build real result
        InputAnswerResult realResult = new InputAnswerResult(
                version.getId(),
                evaluationStatus,
                inputStatuses,
                correct,
                earnedPoints,
                version.getPoints(),
                assignmentCompleted,
                generalExplanation,
                null
        );

        // Apply feedback policy
        InputAnswerResult studentResult = feedbackPolicy.applyPolicy(
                realResult, version.getAnswerFeedbackMode(), assignmentCompleted);

        log.debug("Student {} answered {} question version {}: correct={}, points={}, status={}, feedback={}, assignmentCompleted={}",
                studentId, type, version.getId(), correct, earnedPoints, evaluationStatus, version.getAnswerFeedbackMode(), assignmentCompleted);

        return studentResult;
    }

    private InputDefinition buildDefinition(QuestionType type, String correctAnswer) {
        return switch (type) {
            case SHORT_TEXT -> new InputDefinition(
                    "answer",
                    InputType.TEXT,
                    List.of(correctAnswer),
                    false, // caseSensitive = false (default)
                    true,  // trimWhitespace = true (default)
                    false, // normalizeWhitespace = false (default)
                    false, // normalizeYo = false (default)
                    EvaluationMode.IMMEDIATE
            );
            case NUMBER -> new InputDefinition(
                    "answer",
                    InputType.NUMBER,
                    List.of(correctAnswer),
                    false, // not used for NUMBER
                    null,  // not used for NUMBER
                    null,  // not used for NUMBER
                    null,  // not used for NUMBER
                    EvaluationMode.IMMEDIATE
            );
            default -> throw new IllegalStateException("Unsupported simple value type: " + type);
        };
    }

    private InputAnswerValidator getValidator(QuestionType type) {
        return switch (type) {
            case SHORT_TEXT -> textValidator;
            case NUMBER -> numberValidator;
            default -> throw new IllegalStateException("Unsupported simple value type: " + type);
        };
    }

    private String extractCorrectAnswer(TaskEntity task) {
        List<QuestionOptionEntity> correctOptions = task.getOptions().stream()
                .filter(QuestionOptionEntity::isCorrect)
                .toList();

        if (correctOptions.isEmpty()) {
            throw new BusinessException("Task has no correct answer configured");
        }
        if (correctOptions.size() > 1) {
            throw new BusinessException("Task must have exactly one correct answer, but has " + correctOptions.size());
        }
        String text = correctOptions.get(0).getText();
        if (text == null) {
            throw new BusinessException("Correct answer text is null");
        }
        return text;
    }

    private String buildSnapshotJson(QuestionVersionEntity version, QuestionType type,
                                      String correctAnswer, InputDefinition definition, TaskEntity primaryTask) {
        try {
            // Snapshot contains the evaluation contract: correct answer + validation settings
            // Include Task ID to identify which Task was used for grading (historical reproduction)
            Map<String, Object> validationConfig = new LinkedHashMap<>();
            validationConfig.put("inputType", definition.inputType().name());
            validationConfig.put("caseSensitive", definition.caseSensitive());
            validationConfig.put("evaluationMode", definition.effectiveEvaluationMode().name());

            // Only include TEXT-specific normalization settings for TEXT input type
            if (definition.inputType() == InputType.TEXT) {
                Boolean trimWhitespace = definition.trimWhitespace();
                Boolean normalizeWhitespace = definition.normalizeWhitespace();
                Boolean normalizeYo = definition.normalizeYo();
                if (trimWhitespace != null) {
                    validationConfig.put("trimWhitespace", trimWhitespace);
                }
                if (normalizeWhitespace != null) {
                    validationConfig.put("normalizeWhitespace", normalizeWhitespace);
                }
                if (normalizeYo != null) {
                    validationConfig.put("normalizeYo", normalizeYo);
                }
            }

            Map<String, Object> snapshot = Map.of(
                    "questionType", type.name(),
                    "taskId", primaryTask.getId().toString(),
                    "correctAnswer", correctAnswer,
                    "validationConfig", validationConfig
            );
            return objectMapper.writeValueAsString(snapshot);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize snapshot", e);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize answer payload", e);
        }
    }
}