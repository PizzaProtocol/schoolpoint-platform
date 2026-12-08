package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.RecommendationDto;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidator;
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
import ru.ildar.schoolpoint.assessment.application.service.QuestionAuthorizationService;
import ru.ildar.schoolpoint.assessment.application.service.AnswerFeedbackModePolicy;
import ru.ildar.schoolpoint.assessment.application.service.StudentAssignmentCompletionService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class ExpressionQuestionAnswerServiceRecommendationTest {

    private static final UUID QUESTION_ID = UUID.randomUUID();
    private static final UUID VERSION_ID = UUID.randomUUID();
    private static final UUID TASK_ID = UUID.randomUUID();
    private static final Long STUDENT_ID = 42L;
    private static final Long EXERCISE_ID = 100L;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ExpressionQuestionAnswerService service;

    // ExpressionValidator — реальный бин (@Component). Не мокается.
    @Autowired
    private ExpressionValidator expressionValidator;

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
    private AnswerFeedbackModePolicy feedbackPolicy;

    @MockitoBean
    private StudentAssignmentCompletionService completionService;

    private QuestionEntity question;
    private QuestionVersionEntity version;
    private Exercise exercise;
    private TaskEntity task;

    @BeforeEach
    void setUp() {
        exercise = new Exercise(
                "TEST_EXPRESSION_REC",
                "Test Expression Recommendation Exercise",
                "Description",
                ExerciseType.TASK,
                10,
                30,
                1L,
                1L,
                1L
        );
        setId(exercise, EXERCISE_ID);

        var questionVersionMock = mock(QuestionVersionEntity.class);
        task = TaskEntityTestFactory.createTask(
                questionVersionMock,
                1,
                QuestionType.EXPRESSION,
                "Simplify 4/6",
                null,
                "Simplify the fraction.",
                null
        );
        TaskEntityTestFactory.setId(task, TASK_ID);

        // Correct answer = "6/5" (эталон для всех пяти тестов)
        var correctOption = TaskEntityTestFactory.createOption(task, "6/5", true, 1);
        TaskEntityTestFactory.setOptions(task, List.of(correctOption));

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

        when(feedbackPolicy.applyPolicy(
                any(InputAnswerResult.class),
                any(AnswerFeedbackMode.class),
                any(boolean.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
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

    private void stubVersionFound() {
        when(questionVersionRepository.findByIdWithQuestionAndOptions(VERSION_ID))
                .thenReturn(Optional.of(version));
    }

    // ═════════════════════════════════════════════════════════════════════
    //  Тест 1: correctNonReduced → VERIFIED + recommendations содержат BOTH
    //  correctAnswer = "6/5", studentAnswer = "12/10"
    // ═════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_correctNonReduced_verifiedWithRecommendations() {
        stubVersionFound();
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "12/10"));

        InputAnswerResult result = service.submitAnswer(request);

        assertNotNull(result);
        assertEquals(true, result.correct());
        assertEquals(10, result.earnedPoints());
        assertEquals(QuestionEvaluationStatus.EVALUATED, result.evaluationStatus());
        assertNotNull(result.recommendations());
        assertTrue(result.recommendations().stream()
                .anyMatch(r -> "BOTH".equals(r.type())),
                "Ожидалась рекомендация BOTH для несократимой дроби 12/10, но было: " + result.recommendations());
    }

    // ═════════════════════════════════════════════════════════════════════
    //  Тест 2: correctReduced → VERIFIED + EXTRACT_WHOLE_PART (6/5 improper)
    //  correctAnswer = "6/5", studentAnswer = "6/5"
    // ═════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_correctReduced_verifiedWithExtractWholePartRecommendation() {
        stubVersionFound();
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "6/5"));

        InputAnswerResult result = service.submitAnswer(request);

        assertNotNull(result);
        assertEquals(true, result.correct());
        assertEquals(10, result.earnedPoints());
        assertNotNull(result.recommendations());
        assertTrue(result.recommendations().stream()
                .anyMatch(r -> "EXTRACT_WHOLE_PART".equals(r.type())),
                "Ожидалась рекомендация EXTRACT_WHOLE_PART для 6/5 (improper, not reducible), но было: " + result.recommendations());
    }

    // ═════════════════════════════════════════════════════════════════════
    //  Тест 3: incorrect → NOT_VERIFIED + recommendations содержат BOTH
    //  correctAnswer = "1/2", studentAnswer = "12/10"
    // ═════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_incorrect_notVerifiedWithRecommendations() {
        // Переопределяем правильный ответ на "1/2" только для этого теста
        var incorrectOption = TaskEntityTestFactory.createOption(task, "1/2", true, 1);
        TaskEntityTestFactory.setOptions(task, List.of(incorrectOption));

        stubVersionFound();
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "12/10"));

        InputAnswerResult result = service.submitAnswer(request);

        assertNotNull(result);
        assertEquals(false, result.correct());
        assertEquals(0, result.earnedPoints());
        assertNotNull(result.recommendations());
        assertTrue(result.recommendations().stream()
                .anyMatch(r -> "BOTH".equals(r.type())),
                "Ожидалась рекомендация BOTH, но было: " + result.recommendations());
    }

    // ═════════════════════════════════════════════════════════════════════
    //  Тест 4: correctNonReduced → fullPointsDespiteRecommendations
    //  correctAnswer = "6/5", studentAnswer = "12/10", earnedPoints == maxPoints
    // ═════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_correctNonReduced_fullPointsDespiteRecommendations() {
        stubVersionFound();
        SubmitInputAnswerRequest request = new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "12/10"));

        InputAnswerResult result = service.submitAnswer(request);

        assertNotNull(result);
        assertEquals(10, result.earnedPoints());
        assertEquals(10, result.maxPoints());
    }

    // ═════════════════════════════════════════════════════════════════════
    //  Тест 5: withAndWithoutRecommendations → sameScore
    //  12/10 и 6/5 — одинаковый earnedPoints
    // ═════════════════════════════════════════════════════════════════════

    @Test
    void submitAnswer_withAndWithoutRecommendations_sameScore() {
        stubVersionFound();

        InputAnswerResult withRec = service.submitAnswer(
                new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "12/10")));
        InputAnswerResult withoutRec = service.submitAnswer(
                new SubmitInputAnswerRequest(VERSION_ID, Map.of("answer", "6/5")));

        assertEquals(withRec.earnedPoints(), withoutRec.earnedPoints());
        assertEquals(10, withRec.earnedPoints());
    }
}
