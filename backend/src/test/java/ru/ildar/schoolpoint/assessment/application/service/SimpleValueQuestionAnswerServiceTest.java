package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.dto.StudentSimpleValueQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.validation.input.NumberAnswerValidator;
import ru.ildar.schoolpoint.assessment.application.validation.input.TextAnswerValidator;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SimpleValueQuestionAnswerServiceTest {

    private static final UUID QUESTION_ID = UUID.randomUUID();
    private static final UUID VERSION_ID = UUID.randomUUID();
    private static final UUID TASK_ID = UUID.randomUUID();
    private static final Long STUDENT_ID = 42L;
    private static final Long EXERCISE_ID = 100L;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private AssessmentQuestionRepository questionRepository;

    @Mock
    private QuestionVersionRepository questionVersionRepository;

    @Mock
    private QuestionAttemptRepository attemptRepository;

    @Mock
    private CurrentUserProvider currentUserProvider;

    @Mock
    private QuestionAuthorizationService authorizationService;

    @Mock
    private StudentAssignmentCompletionService completionService;

    @Mock
    private QuestionEntity question;

    @Mock
    private QuestionVersionEntity version;

    private AnswerFeedbackModePolicy feedbackPolicy;
    private SimpleValueQuestionAnswerService service;
    private Exercise exercise;
    private TaskEntity task;
    private QuestionOptionEntity option;

    @BeforeEach
    void setUp() {
        // Use real Exercise instance instead of mock to avoid final method issues
        exercise = new Exercise(
                "TEST_EXERCISE",
                "Test Exercise",
                "Description",
                ExerciseType.TASK,
                10,
                30,
                1L,
                1L,
                1L
        );
        setId(exercise, EXERCISE_ID);

        // Create real TaskEntity using test factory for SHORT_TEXT
        var questionVersion = mock(QuestionVersionEntity.class);
        task = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.SHORT_TEXT,
                "What is the capital of France?",
                null,
                "Paris is the capital of France.",
                null
        );
        TaskEntityTestFactory.setId(task, TASK_ID);
        
        option = TaskEntityTestFactory.createOption(task, "Paris", true, 1);
        TaskEntityTestFactory.setOptions(task, List.of(option));

        feedbackPolicy = new AnswerFeedbackModePolicy();

        service = new SimpleValueQuestionAnswerService(
                questionRepository,
                questionVersionRepository,
                attemptRepository,
                objectMapper,
                currentUserProvider,
                authorizationService,
                feedbackPolicy,
                completionService,
                List.of(new TextAnswerValidator(), new NumberAnswerValidator())
        );

        lenient().when(currentUserProvider.getCurrentUserId()).thenReturn(STUDENT_ID);
        lenient().when(questionRepository.findById(QUESTION_ID)).thenReturn(Optional.of(question));
        lenient().when(question.isDeleted()).thenReturn(false);
        lenient().when(question.getPublishedVersion()).thenReturn(Optional.of(version));
        lenient().when(question.getExercise()).thenReturn(exercise);
        lenient().when(version.getId()).thenReturn(VERSION_ID);
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.SHORT_TEXT);
        lenient().when(version.getPoints()).thenReturn(10);
        lenient().when(version.getAnswerFeedbackMode()).thenReturn(AnswerFeedbackMode.IMMEDIATE);
        lenient().when(version.getStatus()).thenReturn(QuestionStatus.PUBLISHED);
        lenient().when(version.getQuestion()).thenReturn(question);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(task));
        lenient().when(completionService.isCompleted(EXERCISE_ID, STUDENT_ID)).thenReturn(false);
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

    private TaskEntity mockTaskWithType(QuestionType taskType, String correctAnswer) {
        var questionVersion = mock(QuestionVersionEntity.class);
        var taskWithType = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                taskType,
                "What is the capital of France?",
                null,
                "Explanation",
                null
        );
        TaskEntityTestFactory.setId(taskWithType, TASK_ID);
        
        var optionWithType = TaskEntityTestFactory.createOption(taskWithType, correctAnswer, true, 1);
        TaskEntityTestFactory.setOptions(taskWithType, List.of(optionWithType));
        return taskWithType;
    }

    private TaskEntity mockTaskWithType(QuestionType taskType) {
        return mockTaskWithType(taskType, "Paris");
    }

    @Test
    void getStudentQuestion_ShortText_ReturnsResponseWithTaskContent() {
        // Set assignmentCompleted to true so explanation is disclosed
        lenient().when(completionService.isCompleted(EXERCISE_ID, STUDENT_ID)).thenReturn(true);
        
        StudentSimpleValueQuestionResponse response = service.getStudentQuestion(QUESTION_ID);

        assertNotNull(response);
        assertEquals(VERSION_ID, response.questionVersionId());
        // Question text comes from Task.content, not QuestionVersion.questionText
        assertEquals("What is the capital of France?", response.questionText());
        assertEquals(QuestionType.SHORT_TEXT, response.questionType());
        assertEquals(10, response.points());
        assertEquals(AnswerFeedbackMode.IMMEDIATE, response.answerFeedbackMode());
        assertEquals(true, response.assignmentCompleted());
        // Explanation comes from Task.generalExplanation, not QuestionVersion.explanation
        assertEquals("Paris is the capital of France.", response.explanation());
    }

    @Test
    void getStudentQuestion_Number_ReturnsResponse() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.NUMBER);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER, "42")));

        StudentSimpleValueQuestionResponse response = service.getStudentQuestion(QUESTION_ID);

        assertEquals(QuestionType.NUMBER, response.questionType());
    }

    @Test
    void getStudentQuestion_TaskTypeMismatch_ThrowsException() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.SHORT_TEXT);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER)));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Task type mismatch: expected SHORT_TEXT, got NUMBER", ex.getMessage());
    }

    @Test
    void getStudentQuestion_UnsupportedType_ThrowsException() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.INPUT);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Only SHORT_TEXT and NUMBER questions can be viewed through this endpoint", ex.getMessage());
    }

    @Test
    void getStudentQuestion_NoPublishedVersion_ThrowsException() {
        lenient().when(question.getPublishedVersion()).thenReturn(Optional.empty());

        NotFoundException ex = assertThrows(NotFoundException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Question has no published version", ex.getMessage());
    }

    @Test
    void getStudentQuestion_NoPrimaryTask_ThrowsException() {
        lenient().when(version.primaryTask()).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Question version has no primary task", ex.getMessage());
    }

    @Test
    void getStudentQuestion_NoCorrectAnswer_ThrowsException() {
        var questionVersion = mock(QuestionVersionEntity.class);
        var taskNoAnswer = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.SHORT_TEXT,
                "Question?",
                null,
                "Explanation",
                null
        );
        TaskEntityTestFactory.setId(taskNoAnswer, TASK_ID);
        TaskEntityTestFactory.setOptions(taskNoAnswer, List.of());
        lenient().when(version.primaryTask()).thenReturn(Optional.of(taskNoAnswer));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Task has no correct answer configured", ex.getMessage());
    }

    @Test
    void getStudentQuestion_MultipleCorrectAnswers_ThrowsException() {
        var questionVersion = mock(QuestionVersionEntity.class);
        var task = TaskEntityTestFactory.createTask(
                questionVersion,
                1,
                QuestionType.SHORT_TEXT,
                "What is the capital of France?",
                null,
                "Explanation",
                null
        );
        TaskEntityTestFactory.setId(task, TASK_ID);
        
        var opt1 = TaskEntityTestFactory.createOption(task, "Paris", true, 1);
        var opt2 = TaskEntityTestFactory.createOption(task, "Lyon", true, 2);
        TaskEntityTestFactory.setOptions(task, List.of(opt1, opt2));
        lenient().when(version.primaryTask()).thenReturn(Optional.of(task));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.getStudentQuestion(QUESTION_ID));

        assertEquals("Task must have exactly one correct answer, but has 2", ex.getMessage());
    }

    @Test
    void submitAnswer_ShortText_CorrectAnswer_ReturnsCorrect() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "Paris"));

        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(true, result.correct());
        assertEquals(10, result.earnedPoints());
        assertEquals(QuestionEvaluationStatus.EVALUATED, result.evaluationStatus());
        assertEquals(InputEvaluationStatus.CORRECT, result.inputStatuses().get("answer"));
    }

    @Test
    void submitAnswer_ShortText_WrongAnswer_ReturnsIncorrect() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "London"));

        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(false, result.correct());
        assertEquals(0, result.earnedPoints());
        assertEquals(InputEvaluationStatus.INCORRECT, result.inputStatuses().get("answer"));
    }

    @Test
    void submitAnswer_ShortText_CaseInsensitive_ReturnsCorrect() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "paris"));

        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(true, result.correct());
    }

    @Test
    void submitAnswer_ShortText_TrimWhitespace_ReturnsCorrect() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "  Paris  "));

        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(true, result.correct());
    }

    @Test
    void submitAnswer_Number_CorrectAnswer_ReturnsCorrect() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.NUMBER);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER, "42")));

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "42"));

        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(true, result.correct());
        assertEquals(10, result.earnedPoints());
    }

    @Test
    void submitAnswer_Number_EquivalentFormats_ReturnsCorrect() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.NUMBER);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER, "2.0")));

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "2"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(true, result.correct());
    }

    @Test
    void submitAnswer_Number_NegativeNumber_ReturnsCorrect() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.NUMBER);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER, "-5")));

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "-5"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(true, result.correct());
    }

    @Test
    void submitAnswer_Number_InvalidFormat_ReturnsIncorrect() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.NUMBER);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER, "42")));

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "abc"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        InputAnswerResult result = service.submitAnswer(request);

        assertEquals(false, result.correct());
        assertEquals(0, result.earnedPoints());
    }

    @Test
    void submitAnswer_WrongVersionId_ThrowsException() {
        UUID wrongVersionId = UUID.randomUUID();
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(wrongVersionId, Map.of("answer", "Paris"));

        // Mock repository to return empty for the wrong version ID
        // The controller checks path vs body version ID first, so this test might not reach the service
        // But if it does, the service will throw NotFoundException for the wrong version ID
        // The original test expected BusinessException for version ID mismatch
        // In the current implementation, the service throws NotFoundException for wrong version ID
        NotFoundException ex = assertThrows(NotFoundException.class,
                () -> service.submitAnswer(request));

        assertEquals("Question version not found", ex.getMessage());
    }

    @Test
    void submitAnswer_NotPublished_ThrowsException() {
        lenient().when(version.getStatus()).thenReturn(QuestionStatus.DRAFT);

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "Paris"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        ConflictException ex = assertThrows(ConflictException.class,
                () -> service.submitAnswer(request));

        assertEquals("Only PUBLISHED question versions can be answered, but status is DRAFT", ex.getMessage());
    }

    @Test
    void submitAnswer_UnsupportedType_ThrowsException() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.INPUT);

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "Paris"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.submitAnswer(request));

        assertEquals("Only SHORT_TEXT and NUMBER questions can be answered through this endpoint", ex.getMessage());
    }

    @Test
    void submitAnswer_MissingAnswerKey_ThrowsException() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("wrong", "Paris"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.submitAnswer(request));

        assertEquals("Answer must contain exactly one key 'answer'", ex.getMessage());
    }

    @Test
    void submitAnswer_MultipleAnswerKeys_ThrowsException() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "Paris", "extra", "value"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.submitAnswer(request));

        assertEquals("Answer must contain exactly one key 'answer'", ex.getMessage());
    }

    @Test
    void submitAnswer_TaskTypeMismatch_ThrowsException() {
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER)));

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "Paris"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> service.submitAnswer(request));

        assertEquals("Task type mismatch: expected SHORT_TEXT, got NUMBER", ex.getMessage());
    }

    @Test
    void submitAnswer_SnapshotContainsTaskIdAndValidationConfig() {
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "Paris"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        service.submitAnswer(request);

        // Verify attempt was saved with snapshot containing taskId and validationConfig
        var captor = org.mockito.ArgumentCaptor.forClass(ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity.class);
        verify(attemptRepository).save(captor.capture());
        var attempt = captor.getValue();
        String snapshotJson = attempt.getSnapshotJson();
        assertNotNull(snapshotJson);
        assertEquals(true, snapshotJson.contains("taskId"));
        assertEquals(true, snapshotJson.contains(TASK_ID.toString()));
        assertEquals(true, snapshotJson.contains("validationConfig"));
        assertEquals(true, snapshotJson.contains("inputType"));
        assertEquals(true, snapshotJson.contains("caseSensitive"));
        assertEquals(true, snapshotJson.contains("evaluationMode"));
        // TEXT-specific settings should be present for SHORT_TEXT
        assertEquals(true, snapshotJson.contains("trimWhitespace"));
        assertEquals(true, snapshotJson.contains("normalizeWhitespace"));
        assertEquals(true, snapshotJson.contains("normalizeYo"));
    }

    @Test
    void submitAnswer_Number_SnapshotExcludesTextSettings() {
        lenient().when(version.getQuestionType()).thenReturn(QuestionType.NUMBER);
        lenient().when(version.primaryTask()).thenReturn(Optional.of(mockTaskWithType(QuestionType.NUMBER, "42")));

        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "42"));
        lenient().when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));

        service.submitAnswer(request);

        var captor = org.mockito.ArgumentCaptor.forClass(ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity.class);
        verify(attemptRepository).save(captor.capture());
        var attempt = captor.getValue();
        String snapshotJson = attempt.getSnapshotJson();
        assertNotNull(snapshotJson);
        assertEquals(true, snapshotJson.contains("validationConfig"));
        assertEquals(true, snapshotJson.contains("inputType"));
        assertEquals(true, snapshotJson.contains("caseSensitive"));
        assertEquals(true, snapshotJson.contains("evaluationMode"));
        // TEXT-specific settings should NOT be present for NUMBER
        assertEquals(false, snapshotJson.contains("trimWhitespace"));
        assertEquals(false, snapshotJson.contains("normalizeWhitespace"));
        assertEquals(false, snapshotJson.contains("normalizeYo"));
    }

    }