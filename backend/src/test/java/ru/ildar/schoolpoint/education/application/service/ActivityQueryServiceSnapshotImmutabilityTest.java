package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.mapper.ActivityMapper;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ExerciseReference;
import ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV1;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.context.SchoolContext;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Proves the critical architectural invariant:
 *
 * <p>Once an ExerciseReference is created, Activity runtime content must be
 * independent from the live Exercise Library object.
 *
 * <p>Test scenario:
 * <ol>
 *   <li>Activity is created with an ExerciseReference (snapshot exists)</li>
 *   <li>The live Exercise is modified (title, code, questions changed)</li>
 *   <li>ActivityQueryService still returns the ORIGINAL snapshot content</li>
 *   <li>Live Exercise/Question tables are NEVER queried for snapshot-backed Activities</li>
 * </ol>
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ActivityQueryService: Snapshot Immutability Invariant")
class ActivityQueryServiceSnapshotImmutabilityTest {

    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private ActivityMapper activityMapper;
    @Mock
    private AssessmentQuestionRepository questionRepository;
    @Mock
    private ExercisePersistencePort exerciseRepository;
    @Mock
    private ExerciseReferenceRepository exerciseReferenceRepository;
    @Mock
    private SchoolContext schoolContext;

    private ActivityQueryService queryService;

    private static final Long ACTIVITY_ID = 100L;
    private static final Long EXERCISE_ID = 500L;
    private static final Long EXERCISE_REFERENCE_ID = 600L;

    private static final String ORIGINAL_TITLE = "Original Exercise";
    private static final String ORIGINAL_CODE = "EX-001";
    private static final String ORIGINAL_QUESTION_TEXT = "What is 2+2?";

    @BeforeEach
    void setUp() {
        queryService = new ActivityQueryService(
                activityRepository,
                activityMapper,
                questionRepository,
                exerciseRepository,
                exerciseReferenceRepository,
                new ObjectMapper(),
                schoolContext
        );
    }

    @Test
    @DisplayName("Snapshot-backed Activity: returns original content regardless of live Exercise mutations")
    void snapshotBackedActivity_returnsOriginalContent_whenLiveExerciseMutated() {
        // ── Arrange ──────────────────────────────────────────────────────

        // 1. Activity has exerciseReferenceId set (snapshot-backed)
        Activity activity = mock(Activity.class);
        when(activity.getId()).thenReturn(ACTIVITY_ID);
        when(activity.getExerciseReferenceId()).thenReturn(EXERCISE_REFERENCE_ID);

        // 2. The mapper creates a response with exerciseReferenceId mapped
        ActivityResponse response = new ActivityResponse();
        response.setExerciseReferenceId(EXERCISE_REFERENCE_ID);
        when(activityMapper.toResponse(activity)).thenReturn(response);

        // 3. ExerciseReference exists with the ORIGINAL snapshot
        ExerciseSnapshotV1 originalSnapshot = new ExerciseSnapshotV1(
                ExerciseSnapshotV1.CURRENT_VERSION,
                EXERCISE_ID,
                ORIGINAL_CODE,
                ORIGINAL_TITLE,
                "Description",
                "QUIZ",
                "PUBLISHED",
                10,
                30,
                "practice",
                "ru",
                "PUBLIC",
                new ExerciseSnapshotV1.SubjectSnapshot(1L, "Mathematics"),
                List.of(new ExerciseSnapshotV1.TopicSnapshot(1L, "Algebra")),
                List.of(1L),
                List.of(),
                List.of(
                        new ExerciseSnapshotV1.QuestionSnapshot(
                                java.util.UUID.randomUUID(),
                                "Question 1",
                                ORIGINAL_QUESTION_TEXT,
                                "Basic arithmetic",
                                "SINGLE_CHOICE",
                                3,
                                10,
                                List.of(
                                        new ExerciseSnapshotV1.OptionSnapshot(
                                                java.util.UUID.randomUUID(), "4", true, 1),
                                        new ExerciseSnapshotV1.OptionSnapshot(
                                                java.util.UUID.randomUUID(), "5", false, 2)
                                ),
                                null
                        )
                ),
                new ExerciseSnapshotV1.StatsSnapshot(1, 10, 3.0)
        );

        ExerciseReference reference = mock(ExerciseReference.class);
        when(reference.getSnapshot()).thenReturn(new ObjectMapper().valueToTree(originalSnapshot).toString());
        when(exerciseReferenceRepository.findActiveByActivityId(ACTIVITY_ID))
                .thenReturn(Optional.of(reference));

        // ── Act ──────────────────────────────────────────────────────────
        ActivityResponse result = queryService.toResponse(activity);

        // ── Assert ───────────────────────────────────────────────────────

        // Content comes from the SNAPSHOT, not the live Exercise
        assertThat(result.getExerciseTitle()).isEqualTo(ORIGINAL_TITLE);
        assertThat(result.getExerciseCode()).isEqualTo(ORIGINAL_CODE);
        assertThat(result.getQuestionCount()).isEqualTo(1);
        assertThat(result.getQuestionTypes()).containsExactly("SINGLE_CHOICE");

        // CRITICAL: Live Exercise and Question tables are NEVER queried
        verify(questionRepository, never()).findByExerciseIdAndIsDeletedFalse(any());
        verify(exerciseRepository, never()).findByIdAndSchoolId(any(), any());
    }

    @Test
    @DisplayName("Snapshot-backed Activity: live Exercise mutation does NOT affect response")
    void snapshotBackedActivity_ignoresLiveExerciseMutation() {
        // ── Arrange ──────────────────────────────────────────────────────

        Activity activity = mock(Activity.class);
        when(activity.getId()).thenReturn(ACTIVITY_ID);
        when(activity.getExerciseReferenceId()).thenReturn(EXERCISE_REFERENCE_ID);

        ActivityResponse response = new ActivityResponse();
        response.setExerciseReferenceId(EXERCISE_REFERENCE_ID);
        when(activityMapper.toResponse(activity)).thenReturn(response);

        // Snapshot contains the ORIGINAL data
        ExerciseSnapshotV1 originalSnapshot = new ExerciseSnapshotV1(
                ExerciseSnapshotV1.CURRENT_VERSION,
                EXERCISE_ID,
                "EX-001",                     // Original code
                "Original Exercise",           // Original title
                null, null, null, null, null, null, null, null,
                null, null, null, null,
                List.of(
                        new ExerciseSnapshotV1.QuestionSnapshot(
                                java.util.UUID.randomUUID(),
                                "Q1",
                                "Original question",
                                null, "SINGLE_CHOICE", 1, 5,
                                List.of(), null
                        )
                ),
                new ExerciseSnapshotV1.StatsSnapshot(1, 5, 1.0)
        );

        ExerciseReference reference = mock(ExerciseReference.class);
        when(reference.getSnapshot()).thenReturn(new ObjectMapper().valueToTree(originalSnapshot).toString());
        when(exerciseReferenceRepository.findActiveByActivityId(ACTIVITY_ID))
                .thenReturn(Optional.of(reference));

        // After Activity creation, the live Exercise is modified:
        // title → "Modified Exercise", code → "EX-999", question → "Modified question"
        // But we NEVER query these — the snapshot is the source of truth.

        // ── Act ──────────────────────────────────────────────────────────
        ActivityResponse result = queryService.toResponse(activity);

        // ── Assert ───────────────────────────────────────────────────────
        assertThat(result.getExerciseTitle()).isEqualTo("Original Exercise");
        assertThat(result.getExerciseCode()).isEqualTo("EX-001");
        assertThat(result.getQuestionCount()).isEqualTo(1);

        // Verify live tables are NEVER touched
        verifyNoInteractions(questionRepository);
        verifyNoInteractions(exerciseRepository);
    }

    @Test
    @DisplayName("Snapshot-backed Activity: deleted source Exercise does NOT break Activity render")
    void snapshotBackedActivity_survivesDeletedSourceExercise() {
        // ── Arrange ──────────────────────────────────────────────────────

        Activity activity = mock(Activity.class);
        when(activity.getId()).thenReturn(ACTIVITY_ID);
        when(activity.getExerciseReferenceId()).thenReturn(EXERCISE_REFERENCE_ID);

        ActivityResponse response = new ActivityResponse();
        response.setExerciseReferenceId(EXERCISE_REFERENCE_ID);
        when(activityMapper.toResponse(activity)).thenReturn(response);

        // Snapshot exists with original content
        ExerciseSnapshotV1 snapshot = new ExerciseSnapshotV1(
                ExerciseSnapshotV1.CURRENT_VERSION,
                EXERCISE_ID,
                "EX-001",
                "Original Exercise",
                null, null, null, null, null, null, null, null,
                null, null, null, null,
                List.of(
                        new ExerciseSnapshotV1.QuestionSnapshot(
                                java.util.UUID.randomUUID(),
                                "Q1",
                                "Original question",
                                null, "SINGLE_CHOICE", 1, 5,
                                List.of(), null
                        )
                ),
                new ExerciseSnapshotV1.StatsSnapshot(1, 5, 1.0)
        );

        ExerciseReference reference = mock(ExerciseReference.class);
        when(reference.getSnapshot()).thenReturn(new ObjectMapper().valueToTree(snapshot).toString());
        when(exerciseReferenceRepository.findActiveByActivityId(ACTIVITY_ID))
                .thenReturn(Optional.of(reference));

        // Source Exercise has been soft-deleted/archived — findById would return empty
        // But we should NEVER reach that code path

        // ── Act ──────────────────────────────────────────────────────────
        ActivityResponse result = queryService.toResponse(activity);

        // ── Assert ───────────────────────────────────────────────────────
        assertThat(result.getExerciseTitle()).isEqualTo("Original Exercise");
        assertThat(result.getExerciseCode()).isEqualTo("EX-001");
        assertThat(result.getQuestionCount()).isEqualTo(1);

        // Live tables are never touched — the Activity survives Exercise deletion
        verifyNoInteractions(questionRepository);
        verifyNoInteractions(exerciseRepository);
    }

    @Test
    @DisplayName("Snapshot-backed Activity: empty questions in snapshot returns zero count")
    void snapshotBackedActivity_emptyQuestions_returnsZeroCount() {
        // ── Arrange ──────────────────────────────────────────────────────

        Activity activity = mock(Activity.class);
        when(activity.getId()).thenReturn(ACTIVITY_ID);
        when(activity.getExerciseReferenceId()).thenReturn(EXERCISE_REFERENCE_ID);

        ActivityResponse response = new ActivityResponse();
        response.setExerciseReferenceId(EXERCISE_REFERENCE_ID);
        when(activityMapper.toResponse(activity)).thenReturn(response);

        ExerciseSnapshotV1 snapshot = new ExerciseSnapshotV1(
                ExerciseSnapshotV1.CURRENT_VERSION,
                EXERCISE_ID,
                "EX-002",
                "Exercise with no questions",
                null, null, null, null, null, null, null, null,
                null, null, null, null,
                List.of(),
                new ExerciseSnapshotV1.StatsSnapshot(0, 0, null)
        );

        ExerciseReference reference = mock(ExerciseReference.class);
        when(reference.getSnapshot()).thenReturn(new ObjectMapper().valueToTree(snapshot).toString());
        when(exerciseReferenceRepository.findActiveByActivityId(ACTIVITY_ID))
                .thenReturn(Optional.of(reference));

        // ── Act ──────────────────────────────────────────────────────────
        ActivityResponse result = queryService.toResponse(activity);

        // ── Assert ───────────────────────────────────────────────────────
        assertThat(result.getQuestionCount()).isEqualTo(0);
        assertThat(result.getQuestionTypes()).isEmpty();

        verifyNoInteractions(questionRepository);
        verifyNoInteractions(exerciseRepository);
    }

    @Test
    @DisplayName("Legacy Activity without ExerciseReference: falls back to live Exercise/Question tables")
    void legacyActivity_fallsBackToLiveExercise() {
        // ── Arrange ──────────────────────────────────────────────────────

        Activity activity = mock(Activity.class);
        when(activity.getExerciseReferenceId()).thenReturn(null); // No reference
        when(activity.getExerciseId()).thenReturn(EXERCISE_ID);

        ActivityResponse response = new ActivityResponse();
        when(activityMapper.toResponse(activity)).thenReturn(response);

        // Legacy path queries live tables
        when(questionRepository.findByExerciseIdAndIsDeletedFalse(EXERCISE_ID))
                .thenReturn(List.of());

        // ── Act ──────────────────────────────────────────────────────────
        ActivityResponse result = queryService.toResponse(activity);

        // ── Assert ───────────────────────────────────────────────────────
        assertThat(result.getQuestionCount()).isEqualTo(0);
        assertThat(result.getQuestionTypes()).isEmpty();

        // Legacy path DOES query live tables
        verify(questionRepository).findByExerciseIdAndIsDeletedFalse(EXERCISE_ID);

        // But NEVER touches ExerciseReference
        verifyNoInteractions(exerciseReferenceRepository);
    }

    @Test
    @DisplayName("Snapshot-backed Activity: throws when ExerciseReference is missing")
    void snapshotBackedActivity_throwsWhenReferenceMissing() {
        // ── Arrange ──────────────────────────────────────────────────────

        Activity activity = mock(Activity.class);
        when(activity.getId()).thenReturn(ACTIVITY_ID);
        when(activity.getExerciseReferenceId()).thenReturn(EXERCISE_REFERENCE_ID);

        ActivityResponse response = new ActivityResponse();
        when(activityMapper.toResponse(activity)).thenReturn(response);

        // Reference ID is set but the row doesn't exist (data inconsistency)
        when(exerciseReferenceRepository.findActiveByActivityId(ACTIVITY_ID))
                .thenReturn(Optional.empty());

        // ── Act & Assert ─────────────────────────────────────────────────
        assertThatThrownBy(() -> queryService.toResponse(activity))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.NotFoundException.class)
                .hasMessageContaining("ExerciseReference not found");

        // Does NOT fall back to live Exercise
        verifyNoInteractions(questionRepository);
        verifyNoInteractions(exerciseRepository);
    }
}
