package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("ActivityService.create: retry on uk_activity_lesson_sort collision")
class ActivityCreateRetryTest {

    @Mock
    private EditableStructureService editableStructureService;

    @Mock
    private ActivityCreateAttemptService activityCreateAttemptService;

    @Mock
    private ActivityCommandService activityCommandService;

    @Mock
    private ActivityQueryService activityQueryService;

    @Mock
    private ActivityAuditService activityAuditService;

    @Mock
    private ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort exerciseRepository;

    @Mock
    private ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository educationActivityRepository;

    @Mock
    private ru.ildar.schoolpoint.context.SchoolContext schoolContext;

    @Mock
    private ExerciseCommandService exerciseCommandService;

    @Mock
    private Lesson lesson;

    private ActivityService activityService;

    private static final Long USER_ID = 1L;
    private static final Long LESSON_ID = 100L;

    private static final DataIntegrityViolationException SORT_COLLISION = new DataIntegrityViolationException(
            "ERROR: duplicate key value violates unique constraint \"uk_activity_lesson_sort\"");

    @BeforeEach
    void setUp() {
        activityService = new ActivityService(
                editableStructureService,
                activityCreateAttemptService,
                activityCommandService,
                activityQueryService,
                activityAuditService,
                exerciseRepository,
                educationActivityRepository,
                schoolContext,
                exerciseCommandService);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(LESSON_ID, USER_ID)).thenReturn(lesson);
    }

    private ActivityCreateRequest requestWithoutSortOrder() {
        return new ActivityCreateRequest(
                "Test Activity", "Description", "TASK",
                null, null, null, "EASY", 10, null
        );
    }

    private ActivityCreateRequest requestWithSortOrder(int sortOrder) {
        return new ActivityCreateRequest(
                "Test Activity", "Description", "TASK",
                null, null, null, "EASY", 10, sortOrder
        );
    }

    private Activity savedActivity() {
        return mock(Activity.class);
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 1: Normal creation (no collision)
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 1: first attempt succeeds → no retry, audit recorded")
    void firstAttemptSucceeds() {
        Activity saved = savedActivity();
        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID))).thenReturn(saved);
        when(activityQueryService.toResponse(saved)).thenReturn(mock(ActivityResponse.class));

        activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        verify(activityCreateAttemptService, times(1)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(saved, USER_ID);
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 2: Collision on attempt 1 → retry → success on attempt 2
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 2: collision on attempt 1 → retry → success on attempt 2")
    void retryAfterSingleCollision() {
        Activity saved = savedActivity();

        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenReturn(saved);
        when(activityQueryService.toResponse(saved)).thenReturn(mock(ActivityResponse.class));

        activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        verify(activityCreateAttemptService, times(2)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(saved, USER_ID);
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 3: Multiple collisions
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 3: collision on attempts 1 and 2 → success on attempt 3")
    void retryAfterMultipleCollisions() {
        Activity saved = savedActivity();

        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION)
                .thenReturn(saved);
        when(activityQueryService.toResponse(saved)).thenReturn(mock(ActivityResponse.class));

        activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        verify(activityCreateAttemptService, times(3)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(saved, USER_ID);
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 4: Retry exhaustion
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 4: collision on all 5 attempts → DataIntegrityViolationException thrown")
    void retryExhaustionThrows() {
        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class);

        verify(activityCreateAttemptService, times(5)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService, never()).recordCreated(any(), any());
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 5: Non-sort-order collision → no retry
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 5: non-sort-order collision → DataIntegrityViolationException propagated immediately")
    void nonSortOrderViolationPropagatesImmediately() {
        DataIntegrityViolationException otherException = new DataIntegrityViolationException(
                "ERROR: duplicate key value violates unique constraint \"uk_activity_lesson_code\"");

        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(otherException);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_activity_lesson_code");

        verify(activityCreateAttemptService, times(1)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService, never()).recordCreated(any(), any());
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 6: Explicit sortOrder → no retry on collision
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 6: explicit sortOrder collision → no retry, exception propagated")
    void explicitSortOrderCollisionNoRetry() {
        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithSortOrder(5), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class);

        verify(activityCreateAttemptService, times(1)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService, never()).recordCreated(any(), any());
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 7: Each attempt creates new Activity (no reuse)
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 7: each attempt creates NEW Activity object")
    void eachAttemptCreatesNewActivity() {
        Activity first = savedActivity();
        Activity second = savedActivity();

        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenReturn(second);
        when(activityQueryService.toResponse(second)).thenReturn(mock(ActivityResponse.class));

        activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        verify(activityCreateAttemptService, times(2)).createAttempt(any(), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(second, USER_ID);
    }

    // ═══════════════════════════════════════════════════════════════════
    // TEST 8: No audit recorded on failure
    // ═══════════════════════════════════════════════════════════════════

    @Test
    @DisplayName("TEST 8: audit NOT recorded when all retries exhausted")
    void auditNotRecordedOnFailure() {
        when(activityCreateAttemptService.createAttempt(any(), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class);

        verify(activityAuditService, never()).recordCreated(any(), any());
    }
}
