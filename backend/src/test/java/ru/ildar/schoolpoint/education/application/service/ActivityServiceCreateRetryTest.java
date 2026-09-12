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
@DisplayName("ActivityService.create: retry loop")
class ActivityServiceCreateRetryTest {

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

    private ActivityService activityService;

    private static final Long LESSON_ID = 100L;
    private static final Long USER_ID = 1L;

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
                exerciseCommandService
        );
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

    private void stubLessonResolution() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(LESSON_ID, USER_ID)).thenReturn(lesson);
    }

    private Activity createMockActivity(long id) {
        Activity activity = mock(Activity.class);
        when(activity.getId()).thenReturn(id);
        return activity;
    }

    private ActivityResponse createMockResponse(long id) {
        ActivityResponse response = new ActivityResponse();
        response.setId(id);
        response.setLessonId(LESSON_ID);
        response.setCode("ACT-001");
        response.setTitle("Test");
        response.setActivityType("TASK");
        response.setSortOrder(1);
        response.setDifficulty("EASY");
        response.setBasePoints(10);
        response.setVersion(1L);
        return response;
    }

    @Test
    @DisplayName("Success on first attempt: audit called, response returned")
    void successFirstAttempt() {
        stubLessonResolution();
        Activity activity = createMockActivity(1L);
        ActivityResponse response = createMockResponse(1L);

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenReturn(activity);
        when(activityQueryService.toResponse(activity)).thenReturn(response);

        ActivityResponse result = activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(1L);
        verify(activityCreateAttemptService, times(1)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(activity, USER_ID);
    }

    @Test
    @DisplayName("Collision on attempt 1 → retry → success on attempt 2")
    void collisionThenSuccess() {
        stubLessonResolution();
        Activity activity = createMockActivity(2L);
        ActivityResponse response = createMockResponse(2L);

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenReturn(activity);
        when(activityQueryService.toResponse(activity)).thenReturn(response);

        ActivityResponse result = activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(2L);
        verify(activityCreateAttemptService, times(2)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(activity, USER_ID);
    }

    @Test
    @DisplayName("Multiple collisions: attempts 1-3 fail, attempt 4 succeeds")
    void multipleCollisions() {
        stubLessonResolution();
        Activity activity = createMockActivity(4L);
        ActivityResponse response = createMockResponse(4L);

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION)
                .thenReturn(activity);
        when(activityQueryService.toResponse(activity)).thenReturn(response);

        ActivityResponse result = activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(4L);
        verify(activityCreateAttemptService, times(4)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityAuditService).recordCreated(activity, USER_ID);
    }

    @Test
    @DisplayName("All 5 attempts collision → throws original DataIntegrityViolationException on last attempt")
    void exhaustedRetries() {
        stubLessonResolution();

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION)
                .thenThrow(SORT_COLLISION);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_activity_lesson_sort");

        verify(activityCreateAttemptService, times(5)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityAuditService, never()).recordCreated(any(), any());
    }

    @Test
    @DisplayName("Non-sort constraint violation → no retry, throws immediately")
    void nonSortConstraintDoesNotRetry() {
        stubLessonResolution();
        DataIntegrityViolationException otherException = new DataIntegrityViolationException(
                "ERROR: duplicate key value violates unique constraint \"uk_activity_lesson_code\"");

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenThrow(otherException);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_activity_lesson_code");

        verify(activityCreateAttemptService, times(1)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityAuditService, never()).recordCreated(any(), any());
    }

    @Test
    @DisplayName("Explicit sortOrder: collision → no retry, throws immediately")
    void explicitSortOrderNoRetry() {
        stubLessonResolution();

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION);

        assertThatThrownBy(() -> activityService.create(LESSON_ID, requestWithSortOrder(1), USER_ID))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_activity_lesson_sort");

        verify(activityCreateAttemptService, times(1)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityAuditService, never()).recordCreated(any(), any());
    }

    @Test
    @DisplayName("Retry uses result from successful attempt, not failed one")
    void retryUsesResultFromSuccessfulAttempt() {
        stubLessonResolution();
        Activity activity2 = createMockActivity(2L);
        ActivityResponse response2 = createMockResponse(2L);

        when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenThrow(SORT_COLLISION)
                .thenReturn(activity2);
        when(activityQueryService.toResponse(activity2)).thenReturn(response2);

        ActivityResponse result = activityService.create(LESSON_ID, requestWithoutSortOrder(), USER_ID);

        assertThat(result.getId()).isEqualTo(2L);
        verify(activityCreateAttemptService, times(2)).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        verify(activityQueryService).toResponse(activity2);
    }
}
