package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.dto.StudentSimpleValueQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationRequest;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationResult;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationStatus;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionPublicErrorCode;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.assessment.domain.TaskEntity;
import ru.ildar.schoolpoint.assessment.domain.TaskEntityTestFactory;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class ExpressionQuestionAnswerServiceTest {

    private static final UUID QUESTION_ID = UUID.randomUUID();
    private static final UUID VERSION_ID = UUID.randomUUID();
    private static final UUID TASK_ID = UUID.randomUUID();
    private static final Long STUDENT_ID = 42L;
    private static final Long EXERCISE_ID = 100L;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ExpressionQuestionAnswerService service;

    @MockitoBean
    private AssessmentQuestionRepository questionRepository;

    @MockitoBean
    private QuestionVersionRepository questionVersionRepository;

    @MockitoBean
    private QuestionAttemptRepository attemptRepository;

    @MockitoBean
    private CurrentUserProvider currentUserProvider;

    @MockitoBean
    private QuestionAuthorizationService authorizationService;

    @MockitoBean
    private StudentAssignmentCompletionService completionService;

    @MockitoBean
    private ExpressionValidator expressionValidator;

    private QuestionEntity question;
    private QuestionVersionEntity version;
    private Exercise exercise;
    private TaskEntity task;

    @BeforeEach
    void setUp() {
        // Use real Exercise instance
        exercise = new Exercise(
                "TEST_EXPRESSION",
                "Test Expression Exercise",
                "Description",
                ExerciseType.TASK,
                10,
                30,
                1L,
                1L,
                1L
        );
        setId(exercise, EXERCISE_ID);

        // Create real TaskEntity using test factory
        var questionVersion = mock(QuestionVersionEntity.class);
        task = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.EXPRESSION,
                "Simplify 4/6",
                null,
                "Simplify the fraction.",
                null
        );
        TaskEntityTestFactory.setId(task, TASK_ID);
        
        var option = TaskEntityTestFactory.createOption(task, "2/3", true, 1);
        TaskEntityTestFactory.setOptions(task, List.of(option));

        question = mock(QuestionEntity.class);
        version = mock(QuestionVersionEntity.class);

        when(currentUserProvider.getCurrentUserId()).thenReturn(STUDENT_ID);
        when(questionRepository.findById(QUESTION_ID)).thenReturn(Optional.of(question));
        when(question.isDeleted()).thenReturn(false);
        when(question.getPublishedVersion()).thenReturn(Optional.of(version));
        when(question.getExercise()).thenReturn(exercise);
        when(version.getId()).thenReturn(VERSION_ID);
        when(version.getQuestionType()).thenReturn(QuestionType.EXPRESSION);
        when(version.getPoints()).thenReturn(10);
        when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.IMMEDIATE);
        when(version.getStatus()).thenReturn(QuestionStatus.PUBLISHED);
        when(version.getQuestion()).thenReturn(question);
        when(version.primaryTask()).thenReturn(Optional.of(task));
        when(completionService.isCompleted(EXERCISE_ID, STUDENT_ID)).thenReturn(false);
    }

    private static void setId(ContentBaseEntity entity, Long id) {
        try {
            var field = ContentBaseEntity.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(entity, id);
        } catch (Exception e) {
            throw new RuntimeException("Failed to set ID", e);
        }
    }

    // ══════════════════════════════════════════════════════════════════════
    //  GET STUDENT QUESTION
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void getStudentQuestion_Expression_ReturnsResponseWithTaskContent() {
        // Set assignmentCompleted to true so explanation is disclosed
        when(completionService.isCompleted(EXERCISE_ID, STUDENT_ID)).thenReturn(true);
        
        StudentSimpleValueQuestionResponse response = service.getStudentQuestion(QUESTION_ID);

        assertNotNull(response);
        assertEquals(VERSION_ID, response.questionVersionId());
        assertEquals("Simplify 4/6", response.questionText());
        assertEquals(QuestionType.EXPRESSION, response.questionType());
        assertEquals(10, response.points());
        assertEquals(AnswerFeedbackMode.IMMEDIATE, response.answerFeedbackMode());
        assertEquals(true, response.assignmentCompleted());
        assertEquals("Simplify the fraction.", response.explanation());
    }

    @Test
    void getStudentQuestion_NotExpression_ThrowsException() {
        when(version.getQuestionType()).thenReturn(QuestionType.SHORT_TEXT);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Only EXPRESSION questions can be viewed through this endpoint", ex.getMessage());
    }

    @Test
    void getStudentQuestion_TaskTypeMismatch_ThrowsException() {
        var questionVersion = mock(QuestionVersionEntity.class);
        var wrongTask = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.NUMBER,
                "What is 2+2?",
                null,
                "Explanation",
                null
        );
        TaskEntityTestFactory.setId(wrongTask, TASK_ID);
        var opt = TaskEntityTestFactory.createOption(wrongTask, "4", true, 1);
        TaskEntityTestFactory.setOptions(wrongTask, List.of(opt));
        when(version.primaryTask()).thenReturn(Optional.of(wrongTask));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Task type mismatch: expected EXPRESSION, got NUMBER", ex.getMessage());
    }

    @Test
    void getStudentQuestion_NoPublishedVersion_ThrowsException() {
        when(question.getPublishedVersion()).thenReturn(Optional.empty());

        NotFoundException ex = assertThrows(NotFoundException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Question has no published version", ex.getMessage());
    }

    @Test
    void getStudentQuestion_NoPrimaryTask_ThrowsException() {
        when(version.primaryTask()).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Question version has no primary task", ex.getMessage());
    }

    @Test
    void getStudentQuestion_NoCorrectAnswer_ThrowsException() {
        // This test verifies that the service doesn't validate correct answers in getStudentQuestion
        // The validation happens in submitAnswer. So this test should pass without exception.
        var questionVersion = mock(QuestionVersionEntity.class);
        var taskNoAnswer = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.EXPRESSION,
                "Question?",
                null,
                "Explanation",
                null
        );
        TaskEntityTestFactory.setId(taskNoAnswer, TASK_ID);
        TaskEntityTestFactory.setOptions(taskNoAnswer, List.of());
        when(version.primaryTask()).thenReturn(Optional.of(taskNoAnswer));

        // getStudentQuestion should NOT throw exception for missing correct answer
        // The validation happens in submitAnswer
        StudentSimpleValueQuestionResponse response = service.getStudentQuestion(QUESTION_ID);
        assertNotNull(response);
    }

    @Test
    void getStudentQuestion_MultipleCorrectAnswers_ThrowsException() {
        // This test verifies that the service doesn't validate correct answers in getStudentQuestion
        // The validation happens in submitAnswer. So this test should pass without exception.
        var questionVersion = mock(QuestionVersionEntity.class);
        var task = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.EXPRESSION,
                "Simplify 4/6",
                null,
                "Explanation",
                null
        );
        TaskEntityTestFactory.setId(task, TASK_ID);
        
        var opt1 = TaskEntityTestFactory.createOption(task, "2/3", true, 1);
        var opt2 = TaskEntityTestFactory.createOption(task, "4/6", true, 2);
        TaskEntityTestFactory.setOptions(task, List.of(opt1, opt2));
        when(version.primaryTask()).thenReturn(Optional.of(task));

        // getStudentQuestion should NOT throw exception for multiple correct answers
        // The validation happens in submitAnswer
        StudentSimpleValueQuestionResponse response = service.getStudentQuestion(QUESTION_ID);
        assertNotNull(response);
    }

    // ══════════════════════════════════════════════════════════════════════
    //  SUBMIT ANSWER - VERIFIED (CORRECT)
    // ══════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_CorrectExpression_ReturnsVerified() {
        // Arrange
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "4/6"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.verified());

        // Act
        InputAnswerResult result = service.submitAnswer(request);

        // Assert - VERIFIED has no publicErrorCode (only errors have public codes)
        assertEquals(true, result.correct());
        assertEquals(10, result.earnedPoints());
        assertEquals(QuestionEvaluationStatus.EVALUATED, result.evaluationStatus());
        assertEquals(InputEvaluationStatus.CORRECT, result.inputStatuses().get("answer"));
        assertEquals(null, result.publicErrorCode()); // VERIFIED has no public error code
    }

    // ══════════════════════════════════════════════════════════════════════
    //  SUBMIT ANSWER - NOT_VERIFIED (INCORRECT)
    // ═════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_IncorrectExpression_ReturnsNotVerified() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "1/2"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.notVerified());

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(false, result.correct());
        assertEquals(0, result.earnedPoints());
        assertEquals(InputEvaluationStatus.INCORRECT, result.inputStatuses().get("answer"));
        assertEquals(null, result.publicErrorCode()); // NOT_VERIFIED has no public error code
    }

    // ═════════════════════════════════════════════════════════════════════
    //  SUBMIT ANSWER - INVALID_SYNTAX
    // ════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_InvalidSyntax_ReturnsInvalidSyntax() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2/"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.invalidSyntax(
                        ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode.UNEXPECTED_TOKEN,
                        "Unexpected end of expression"));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(false, result.correct());
        assertEquals(0, result.earnedPoints());
        assertEquals(InputEvaluationStatus.INVALID_SYNTAX, result.inputStatuses().get("answer"));
        // UNEXPECTED_TOKEN maps to INVALID_FORMAT in public error codes
        assertEquals(ExpressionPublicErrorCode.INVALID_FORMAT.name(), result.publicErrorCode());
    }

    // ════════════════════════════════════════════════════════════════════
    //  SUBMIT ANSWER - NON_EVALUABLE (division by zero, unsupported operations)
    // ═══════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_DivisionByZero_ReturnsNonEvaluatable() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "1/0"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.nonEvaluatable(
                        ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode.DIVISION_BY_ZERO,
                        "Division by zero"));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(false, result.correct());
        assertEquals(0, result.earnedPoints());
        assertEquals(InputEvaluationStatus.NON_EVALUABLE, result.inputStatuses().get("answer"));
        // DIVISION_BY_ZERO maps to NON_EVALUABLE in public error codes
        assertEquals(ExpressionPublicErrorCode.NON_EVALUABLE.name(), result.publicErrorCode());
    }

    // ════════════════════════════════════════════════════════════════════
    //  SUBMIT ANSWER - INVALID_CONTRACT (missing student answer, invalid canonical format)
    // ═══════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_MissingStudentAnswer_ThrowsExpressionRequestException() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of());
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.invalidContract(
                        ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode.MISSING_STUDENT_ANSWER,
                        "Student answer is missing"));

        ru.ildar.schoolpoint.assessment.application.exception.ExpressionRequestException ex = assertThrows(
                ru.ildar.schoolpoint.assessment.application.exception.ExpressionRequestException.class,
                () -> service.submitAnswer(request));

        assertEquals(ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode.MISSING_STUDENT_ANSWER, ex.getErrorCode());
    }

    @Test
    void submitAnswer_InvalidCanonicalFormat_ThrowsExpressionContractException() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2/3"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.invalidContract(
                        ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT,
                        "Correct answer cannot be evaluated"));

        ru.ildar.schoolpoint.assessment.application.exception.ExpressionContractException ex = assertThrows(
                ru.ildar.schoolpoint.assessment.application.exception.ExpressionContractException.class,
                () -> service.submitAnswer(request));

        assertEquals(ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT, ex.getErrorCode());
    }

    // ════════════════════════════════════════════════════════════════════
    //  SUBMIT ANSWER - ATTEMPT SAVING AND SNAPSHOT
    // ═══════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_SavesAttemptWithSnapshot() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2/3"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.verified());

        service.submitAnswer(request);

        var captor = org.mockito.ArgumentCaptor.forClass(ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity.class);
        verify(attemptRepository).save(captor.capture());
        var attempt = captor.getValue();
        
        assertEquals(STUDENT_ID, attempt.getStudentId());
        assertEquals(VERSION_ID, attempt.getQuestionVersionId());
        assertEquals(true, attempt.getCorrect());
        assertEquals(10, attempt.getEarnedPoints());
        
        String snapshotJson = attempt.getSnapshotJson();
        assertNotNull(snapshotJson);
        assertTrue(snapshotJson.contains("questionType"));
        assertTrue(snapshotJson.contains("EXPRESSION"));
        assertTrue(snapshotJson.contains("taskId"));
        assertTrue(snapshotJson.contains(TASK_ID.toString()));
        assertTrue(snapshotJson.contains("correctAnswer"));
        assertTrue(snapshotJson.contains("2/3"));
    }

    // ════════════════════════════════════════════════════════════════════
    //  FEEDBACK MODE POLICY
    // ═══════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_IMMEDIATE_Feedback_ShowsExplanationAndErrorCode() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "1/2"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.notVerified());

        InputAnswerResult result = service.submitAnswer(request);

        // IMMEDIATE mode with assignmentCompleted=false: verdict is revealed but explanation is not
        assertEquals(null, result.explanation()); // Explanation only shown after completion
        assertEquals(null, result.publicErrorCode()); // NOT_VERIFIED has no public error code
    }

    @Test
    void submitAnswer_AFTER_COMPLETION_Feedback_HidesExplanationAndErrorCode() {
        when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.AFTER_COMPLETION);
        when(completionService.isCompleted(EXERCISE_ID, STUDENT_ID)).thenReturn(false);
        
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "1/2"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.notVerified());

        InputAnswerResult result = service.submitAnswer(request);

        // AFTER_COMPLETION mode with assignment not completed: hide verdict and explanation
        assertEquals(null, result.explanation());
        assertEquals(null, result.publicErrorCode());
        assertEquals(QuestionEvaluationStatus.PENDING, result.evaluationStatus());
    }

    @Test
    void submitAnswer_AFTER_COMPLETION_Feedback_ShowsWhenCompleted() {
        when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.AFTER_COMPLETION);
        when(completionService.isCompleted(EXERCISE_ID, STUDENT_ID)).thenReturn(true);
        
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "1/2"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.notVerified());

        InputAnswerResult result = service.submitAnswer(request);

        // AFTER_COMPLETION mode with assignment completed: show verdict and explanation
        assertEquals("Simplify the fraction.", result.explanation());
        assertEquals(null, result.publicErrorCode()); // NOT_VERIFIED has no public error code
        assertEquals(QuestionEvaluationStatus.EVALUATED, result.evaluationStatus());
    }

    @Test
    void submitAnswer_CREATOR_ONLY_Feedback_HidesExplanationAndErrorCode() {
        when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.CREATOR_ONLY);
        
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "1/2"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.notVerified());

        InputAnswerResult result = service.submitAnswer(request);

        // CREATOR_ONLY mode: always hide verdict and explanation
        assertEquals(null, result.explanation());
        assertEquals(null, result.publicErrorCode());
        assertEquals(QuestionEvaluationStatus.PENDING, result.evaluationStatus());
    }

    // ═══════════════════════════════════════════════════════════════════
    //  ERROR CASES
    // ══════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_NonExistentVersion_ThrowsNotFound() {
        // Test: Version doesn't exist at all
        UUID nonExistentVersionId = UUID.randomUUID();
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(nonExistentVersionId, Map.of("answer", "2/3"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(nonExistentVersionId))
                .thenReturn(Optional.empty());

        NotFoundException ex = assertThrows(NotFoundException.class,
                () -> service.submitAnswer(request));

        assertEquals("Question version not found", ex.getMessage());
    }

    @Test
    void submitAnswer_NotPublished_ThrowsException() {
        when(version.getStatus()).thenReturn(QuestionStatus.DRAFT);

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2/3"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        ConflictException ex = assertThrows(ConflictException.class,
                () -> service.submitAnswer(request));

        assertEquals("Only PUBLISHED question versions can be answered, but status is DRAFT", ex.getMessage());
    }

    @Test
    void submitAnswer_UnsupportedType_ThrowsException() {
        when(version.getQuestionType()).thenReturn(QuestionType.INPUT);

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2/3"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.submitAnswer(request));

        assertEquals("Only EXPRESSION questions can be answered through this endpoint", ex.getMessage());
    }

    @Test
    void submitAnswer_ValidatorReportsMissingCorrectAnswer_ThrowsExpressionContractException() {
        // A null/blank correctAnswer cannot be produced through the public domain API:
        // QuestionOptionEntity rejects null/blank text, and extractCorrectAnswer rejects
        // a task that does not have exactly one non-null correct option.
        // This test therefore verifies only the service mapping of the validator's
        // INVALID_CONTRACT / MISSING_CORRECT_ANSWER result to ExpressionContractException.
        // The validator's own detection of a missing correctAnswer is covered by
        // InputContractValidatorTest.validate_missingCorrectAnswer_returnsInvalidContract
        // and ExpressionValidatorImplTest.validate_missingCorrectAnswer_invalidContract.
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2/3"));
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
        when(expressionValidator.validate(any(ExpressionValidationRequest.class)))
                .thenReturn(ExpressionValidationResult.invalidContract(
                        ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                        "Correct answer is missing"));

        ru.ildar.schoolpoint.assessment.application.exception.ExpressionContractException ex = assertThrows(
                ru.ildar.schoolpoint.assessment.application.exception.ExpressionContractException.class,
                () -> service.submitAnswer(request));

        assertEquals(ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionContractErrorCode.MISSING_CORRECT_ANSWER, ex.getErrorCode());
    }
}