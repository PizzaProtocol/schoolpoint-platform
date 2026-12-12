package ru.ildar.schoolpoint.education.application.service.snapshot;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidator;
import ru.ildar.schoolpoint.education.application.service.snapshot.SnapshotQuestionAttemptService;
import ru.ildar.schoolpoint.education.domain.model.ExerciseReference;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV1;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV2;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;
import ru.ildar.schoolpoint.education.application.service.StudentExerciseSnapshotService;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.question.entity.StudentQuestionAttemptEntity;
import ru.ildar.schoolpoint.question.enums.AttemptSource;
import ru.ildar.schoolpoint.question.repository.StudentQuestionAttemptRepository;
import ru.ildar.schoolpoint.progression.domain.XpGainResult;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.service.XpService;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

/**
 * Интеграционный тест рекомендаций для {@link SnapshotQuestionAttemptService}.
 *
 * <p>Проверяет, что рекомендации этапа 4 (EXTRACT_WHOLE_PART, REDUCE_FRACTION, BOTH)
 * проходят через реальный {@link ExpressionValidator} в Snapshot-потоке и
 * возвращаются в {@link SnapshotAttemptResult.recommendations}.
 *
 * <p>Требует PostgreSQL через Testcontainers (профиль testcontainers).
 * Если Docker недоступен и локальный PostgreSQL не слушает TCP 5432,
 * контекст не поднимется — тест не выполнится.
 */
@SpringBootTest
@ActiveProfiles("testcontainers")
class SnapshotQuestionAttemptServiceRecommendationTest extends AbstractPostgresIntegrationTest {

    private static final Long STUDENT_ID = 42L;
    private static final Long EXERCISE_REFERENCE_ID = 100L;
    private static final UUID QUESTION_SNAPSHOT_ID = UUID.randomUUID();
    private static final UUID IDEMPOTENCY_KEY = UUID.randomUUID();

    @Autowired
    private SnapshotQuestionAttemptService service;

    @Autowired
    private ExpressionValidator expressionValidator; // REAL, не мокаем

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private ExerciseReferenceRepository exerciseReferenceRepository;

    @MockitoBean
    private StudentProfileRepository studentProfileRepository;

    @MockitoBean
    private StudentQuestionAttemptRepository attemptRepository;

    @MockitoBean
    private XpService xpService;

    @MockitoBean
    private CurrentUserProvider currentUserProvider;

    @MockitoBean
    private StudentExerciseSnapshotService snapshotReader;

    @BeforeEach
    void setUp() {
        when(currentUserProvider.getCurrentUserId()).thenReturn(STUDENT_ID);
        when(xpService.addXp(any(), anyInt())).thenReturn(
                XpGainResult.of(1, 2, 10, 100));

        StudentProfileEntity profile = mock(StudentProfileEntity.class);
        when(profile.getId()).thenReturn(STUDENT_ID);
        when(studentProfileRepository.findByUserIdForUpdate(STUDENT_ID))
                .thenReturn(Optional.of(profile));

        when(attemptRepository.existsByStudentProfileIdAndExerciseReferenceIdAndQuestionSnapshotIdAndAttemptSourceAndCorrectTrue(
                anyLong(), anyLong(), any(UUID.class), any(AttemptSource.class)))
                .thenReturn(false);
    }

    // ==================== Тест 1: V1 EXPRESSION → recommendations содержат BOTH ====================

    @Test
    void checkExpressionV1_returnsRecommendationsInResult() throws Exception {
        // correctAnswer = "6/5", studentAnswer = "12/10" → VERIFIED + BOTH recommendation
        String snapshotJson = buildV1Snapshot(QUESTION_SNAPSHOT_ID, "6/5", 10);
        ExerciseReference reference = new ExerciseReference(1L, 100L, 1, snapshotJson, STUDENT_ID);
        setId(reference, EXERCISE_REFERENCE_ID);

        ExerciseSnapshotV1 snapshot = objectMapper.readValue(snapshotJson, ExerciseSnapshotV1.class);

        when(exerciseReferenceRepository.findById(EXERCISE_REFERENCE_ID))
                .thenReturn(Optional.of(reference));
        when(snapshotReader.getRawSnapshot(EXERCISE_REFERENCE_ID))
                .thenReturn(snapshot);
        when(attemptRepository.findByIdempotencyKeyAndStudentProfileId(IDEMPOTENCY_KEY, STUDENT_ID))
                .thenReturn(Optional.empty());

        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID,
                Map.of("answer", "12/10"), null, IDEMPOTENCY_KEY);

        SnapshotAttemptResult result = service.submitSnapshotAttempt(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID, request);

        assertEquals(true, result.correct(), "Ожидался VERIFIED для 12/10 (эквивалентно 6/5)");
        assertTrue(result.recommendations().stream()
                .anyMatch(r -> "BOTH".equals(r.type())),
                "Ожидалась рекомендация BOTH для 12/10 (improper, reducible), но было: " + result.recommendations());
    }

    // ==================== Тест 2: V2 EXPRESSION-task → recommendations содержат BOTH ====================

    @Test
    void checkExpressionV2ForTask_returnsRecommendationsInResult() throws Exception {
        // correctAnswer = "6/5", studentAnswer = "12/10" → VERIFIED + BOTH recommendation
        String snapshotJson = buildV2Snapshot(QUESTION_SNAPSHOT_ID, "6/5", 10);
        ExerciseReference reference = new ExerciseReference(1L, 100L, 2, snapshotJson, STUDENT_ID);
        setId(reference, EXERCISE_REFERENCE_ID);

        ExerciseSnapshotV2 snapshot = objectMapper.readValue(snapshotJson, ExerciseSnapshotV2.class);

        when(exerciseReferenceRepository.findById(EXERCISE_REFERENCE_ID))
                .thenReturn(Optional.of(reference));
        when(snapshotReader.getRawSnapshot(EXERCISE_REFERENCE_ID))
                .thenReturn(snapshot);
        when(attemptRepository.findByIdempotencyKeyAndStudentProfileId(IDEMPOTENCY_KEY, STUDENT_ID))
                .thenReturn(Optional.empty());

        // V2 answer key: <taskId>:answer
        UUID taskId = UUID.randomUUID();
        // Пересобираем снапшот с известным taskId
        snapshotJson = buildV2SnapshotWithTaskId(QUESTION_SNAPSHOT_ID, taskId, "6/5", 10);
        snapshot = objectMapper.readValue(snapshotJson, ExerciseSnapshotV2.class);
        when(snapshotReader.getRawSnapshot(EXERCISE_REFERENCE_ID))
                .thenReturn(snapshot);

        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID,
                Map.of(taskId + ":answer", "12/10"), null, IDEMPOTENCY_KEY);

        SnapshotAttemptResult result = service.submitSnapshotAttempt(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID, request);

        assertEquals(true, result.correct(), "Ожидался VERIFIED для 12/10 (эквивалентно 6/5)");
        assertTrue(result.recommendations().stream()
                .anyMatch(r -> "BOTH".equals(r.type())),
                "Ожидалась рекомендация BOTH для 12/10 (improper, reducible), но было: " + result.recommendations());
    }

    // ==================== Тест 3: Идемпотентность → кэшированный результат ====================

    @Test
    void idempotentSubmit_returnsCachedRecommendations() throws Exception {
        // Существующая попытка (результат из кэша при повторном submit с тем же idempotencyKey)
        StudentQuestionAttemptEntity existing = new StudentQuestionAttemptEntity();
        existing.setExerciseReferenceId(EXERCISE_REFERENCE_ID);
        existing.setQuestionSnapshotId(QUESTION_SNAPSHOT_ID);
        existing.setCorrect(true);
        existing.setEarnedPoints(10);
        existing.setMaxPoints(10);
        existing.setXpAwarded(true);
        existing.setAnsweredAt(Instant.now());

        // findByIdempotencyKeyAndStudentProfileId возвращает существующую попытку
        when(attemptRepository.findByIdempotencyKeyAndStudentProfileId(IDEMPOTENCY_KEY, STUDENT_ID))
                .thenReturn(Optional.of(existing));

        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID,
                Map.of("answer", "12/10"), null, IDEMPOTENCY_KEY);

        SnapshotAttemptResult result = service.submitSnapshotAttempt(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID, request);

        assertEquals(true, result.correct());
        assertEquals(10, result.earnedPoints());
        // toSnapshotAttemptResult использует конструктор без recommendations → пусто
        assertTrue(result.recommendations().isEmpty(),
                "Кэшированный результат (через toSnapshotAttemptResult) не содержит рекомендаций: " + result.recommendations());
    }

    // ==================== Тест 4: Технические статусы отфильтрованы ====================

    @Test
    void technicalStatuses_filteredOutByToRecommendationDtos() throws Exception {
        // studentAnswer = "1/0" → деление на ноль → NON_EVALUABLE → рекомендаций нет
        String snapshotJson = buildV1Snapshot(QUESTION_SNAPSHOT_ID, "6/5", 10);
        ExerciseReference reference = new ExerciseReference(1L, 100L, 1, snapshotJson, STUDENT_ID);
        setId(reference, EXERCISE_REFERENCE_ID);

        ExerciseSnapshotV1 snapshot = objectMapper.readValue(snapshotJson, ExerciseSnapshotV1.class);

        when(exerciseReferenceRepository.findById(EXERCISE_REFERENCE_ID))
                .thenReturn(Optional.of(reference));
        when(snapshotReader.getRawSnapshot(EXERCISE_REFERENCE_ID))
                .thenReturn(snapshot);
        when(attemptRepository.findByIdempotencyKeyAndStudentProfileId(IDEMPOTENCY_KEY, STUDENT_ID))
                .thenReturn(Optional.empty());

        SnapshotAttemptRequest request = new SnapshotAttemptRequest(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID,
                Map.of("answer", "1/0"), null, IDEMPOTENCY_KEY);

        SnapshotAttemptResult result = service.submitSnapshotAttempt(
                EXERCISE_REFERENCE_ID, QUESTION_SNAPSHOT_ID, request);

        assertEquals(false, result.correct(), "1/0 — деление на ноль, неверно");
        assertTrue(result.recommendations().isEmpty(),
                "Технические статусы не должны порождать рекомендации, но было: " + result.recommendations());
    }

    // ==================== Helpers ====================

    private String buildV1Snapshot(UUID questionId, String correctAnswer, int points) throws Exception {
        ExerciseSnapshotV1.OptionSnapshot option = new ExerciseSnapshotV1.OptionSnapshot(
                UUID.randomUUID(), correctAnswer, true, 1);
        ExerciseSnapshotV1.QuestionSnapshot question = new ExerciseSnapshotV1.QuestionSnapshot(
                questionId, "Test", "Test question", null, "EXPRESSION", 2, points,
                List.of(option), null);
        ExerciseSnapshotV1 snapshot = new ExerciseSnapshotV1(
                1, 1L, "EX-1", "Test Exercise", "Test", "QUIZ", "PUBLISHED", 10, 10,
                "PRACTICE", "ru", "PUBLIC",
                new ExerciseSnapshotV1.SubjectSnapshot(1L, "Math"),
                List.of(), List.of(), List.of(),
                List.of(question),
                new ExerciseSnapshotV1.StatsSnapshot(1, 10, 2.0));
        return objectMapper.writeValueAsString(snapshot);
    }

    private String buildV2Snapshot(UUID questionId, String correctAnswer, int points) throws Exception {
        UUID taskId = UUID.randomUUID();
        return buildV2SnapshotWithTaskId(questionId, taskId, correctAnswer, points);
    }

    private String buildV2SnapshotWithTaskId(UUID questionId, UUID taskId, String correctAnswer, int points)
            throws Exception {
        ExerciseSnapshotV2.OptionSnapshot option = new ExerciseSnapshotV2.OptionSnapshot(
                UUID.randomUUID(), correctAnswer, true, 1);
        ExerciseSnapshotV2.TaskSnapshot task = new ExerciseSnapshotV2.TaskSnapshot(
                taskId, 1, "EXPRESSION", null, null, null, null, List.of(option));
        ExerciseSnapshotV2.QuestionSnapshotV2 question = new ExerciseSnapshotV2.QuestionSnapshotV2(
                questionId, "Test", "Test question", null, "EXPRESSION", 2, points, null,
                List.of(task), List.of(option));
        ExerciseSnapshotV2 snapshot = new ExerciseSnapshotV2(
                2, 1L, "EX-1", "Test Exercise", "Test", "QUIZ", "PUBLISHED", 10, 10,
                "PRACTICE", "ru", "PUBLIC",
                new ExerciseSnapshotV2.SubjectSnapshot(1L, "Math"),
                List.of(), List.of(), List.of(),
                List.of(question),
                new ExerciseSnapshotV2.StatsSnapshot(1, 10, 2.0));
        return objectMapper.writeValueAsString(snapshot);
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
}
