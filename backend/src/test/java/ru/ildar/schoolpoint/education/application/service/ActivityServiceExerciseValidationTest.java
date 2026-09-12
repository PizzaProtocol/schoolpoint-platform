package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("ActivityService: Exercise Validation & Delegation")
class ActivityServiceExerciseValidationTest {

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
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private EducationActivityRepository activityPersistenceRepository;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private ExerciseCommandService exerciseCommandService;

    private ActivityService activityService;

    private static final Long USER_ID = 1L;
    private static final Long LESSON_ID = 10L;
    private static final Long EXERCISE_ID = 100L;
    private static final Long SCHOOL_ID = 42L;

    @BeforeEach
    void setUp() {
        activityService = new ActivityService(
                editableStructureService,
                activityCreateAttemptService,
                activityCommandService,
                activityQueryService,
                activityAuditService,
                exercisePersistencePort,
                activityPersistenceRepository,
                schoolContext,
                exerciseCommandService
        );
    }

    private ActivityCreateRequest baseRequest() {
        return new ActivityCreateRequest(
                "Test Activity", "Description", "TASK",
                null, null, EXERCISE_ID, "MEDIUM", 10, null
        );
    }

    private Exercise exerciseMock(ExerciseStatus status) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getStatus()).thenReturn(status);
        lenient().when(exercise.isDeleted()).thenReturn(false);
        return exercise;
    }

    private void stubResolvedLesson() {
        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(LESSON_ID, USER_ID)).thenReturn(lesson);
    }

    private ru.ildar.schoolpoint.education.domain.model.Activity createdActivity;
    private ru.ildar.schoolpoint.education.application.dto.ActivityResponse expectedResponse;

    private void stubCreateAttemptSuccess() {
        createdActivity = mock(ru.ildar.schoolpoint.education.domain.model.Activity.class);
        expectedResponse = mock(ru.ildar.schoolpoint.education.application.dto.ActivityResponse.class);
        lenient().when(activityCreateAttemptService.createAttempt(eq(LESSON_ID), any(), eq(USER_ID)))
                .thenReturn(createdActivity);
        lenient().when(activityQueryService.toResponse(createdActivity)).thenReturn(expectedResponse);
    }

    private void stubSchoolContext(Long schoolId) {
        if (schoolId != null) {
            SchoolContextData contextData = mock(SchoolContextData.class);
            when(contextData.id()).thenReturn(schoolId);
            lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(contextData));
        } else {
            lenient().when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Exercise Validation
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Exercise validation on Activity creation")
    class ExerciseValidation {

        @Test
        @DisplayName("Throws NotFoundException when exercise not found or inaccessible")
        void throwsWhenExerciseNotFound() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.empty());

            ActivityCreateRequest request = baseRequest();

            assertThatThrownBy(() -> activityService.create(LESSON_ID, request, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Exercise not found or inaccessible");

            verify(activityCreateAttemptService, never()).createAttempt(any(), any(), any());
        }

        @Test
        @DisplayName("Throws BusinessException when exercise is archived")
        void throwsWhenExerciseIsArchived() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            Exercise exercise = exerciseMock(ExerciseStatus.ARCHIVED);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.of(exercise));

            ActivityCreateRequest request = baseRequest();

            assertThatThrownBy(() -> activityService.create(LESSON_ID, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot attach archived exercise");
        }

        @Test
        @DisplayName("Throws BusinessException when attached exercise is marked as deleted")
        void throwsWhenExerciseIsDeleted() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            Exercise exercise = mock(Exercise.class);
            lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
            lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
            when(exercise.isDeleted()).thenReturn(true);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.of(exercise));

            ActivityCreateRequest request = baseRequest();

            assertThatThrownBy(() -> activityService.create(LESSON_ID, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Exercise is deleted");

            verify(activityCreateAttemptService, never()).createAttempt(any(), any(), any());
        }

        @Test
        @DisplayName("Allows attachment of DRAFT exercise")
        void allowsDraftExercise() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            stubCreateAttemptSuccess();
            Exercise exercise = exerciseMock(ExerciseStatus.DRAFT);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.of(exercise));

            ActivityCreateRequest request = baseRequest();

            var result = activityService.create(LESSON_ID, request, USER_ID);

            assertThat(result).isSameAs(expectedResponse);
            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID);
            verify(activityCreateAttemptService).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
            verify(activityAuditService).recordCreated(createdActivity, USER_ID);
            verify(activityQueryService).toResponse(createdActivity);
        }

        @Test
        @DisplayName("Allows attachment of PUBLISHED exercise")
        void allowsPublishedExercise() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            stubCreateAttemptSuccess();
            Exercise exercise = exerciseMock(ExerciseStatus.PUBLISHED);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.of(exercise));

            ActivityCreateRequest request = baseRequest();

            var result = activityService.create(LESSON_ID, request, USER_ID);

            assertThat(result).isSameAs(expectedResponse);
            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID);
            verify(activityCreateAttemptService).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
            verify(activityAuditService).recordCreated(createdActivity, USER_ID);
            verify(activityQueryService).toResponse(createdActivity);
        }

        @Test
        @DisplayName("Handles attachment when schoolContext is absent (system scope lookup)")
        void allowsSystemScopeLookupWhenSchoolContextAbsent() {
            stubResolvedLesson();
            stubSchoolContext(null);
            stubCreateAttemptSuccess();

            Exercise systemExercise = exerciseMock(ExerciseStatus.PUBLISHED);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, null))
                    .thenReturn(Optional.of(systemExercise));

            ActivityCreateRequest request = baseRequest();

            var result = activityService.create(LESSON_ID, request, USER_ID);

            assertThat(result).isSameAs(expectedResponse);
            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_ID, null);
            verify(activityCreateAttemptService).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
            verify(activityAuditService).recordCreated(createdActivity, USER_ID);
        }

        @Test
        @DisplayName("Exercise outside current school scope is not accessible")
        void exerciseOutsideCurrentSchoolScope_notAccessible() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.empty());

            ActivityCreateRequest request = baseRequest();

            assertThatThrownBy(() -> activityService.create(LESSON_ID, request, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Exercise not found or inaccessible");

            verify(activityCreateAttemptService, never()).createAttempt(any(), any(), any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Command Delegation (no direct usageCount manipulation)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Command delegation")
    class CommandDelegation {

        @Test
        @DisplayName("Delegates creation to ActivityCreateAttemptService (no direct increment)")
        void delegatesCreationToAttemptService() {
            stubResolvedLesson();
            stubSchoolContext(SCHOOL_ID);
            stubCreateAttemptSuccess();
            Exercise exercise = exerciseMock(ExerciseStatus.PUBLISHED);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                    .thenReturn(Optional.of(exercise));

            ActivityCreateRequest request = baseRequest();

            var result = activityService.create(LESSON_ID, request, USER_ID);

            assertThat(result).isSameAs(expectedResponse);
            verify(activityCreateAttemptService).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
            verify(exercisePersistencePort, never()).incrementUsageCount(any(), any());
        }

        @Test
        @DisplayName("Skips validation when exerciseId is null")
        void skipsValidationWhenExerciseIdIsNull() {
            stubResolvedLesson();
            stubCreateAttemptSuccess();

            ActivityCreateRequest request = new ActivityCreateRequest(
                    "Test", "Desc", "TASK",
                    null, null, null, "MEDIUM", 10, null
            );

            var result = activityService.create(LESSON_ID, request, USER_ID);

            assertThat(result).isSameAs(expectedResponse);
            verify(exercisePersistencePort, never()).findByIdAndSchoolId(any(), any());
            verify(activityCreateAttemptService).createAttempt(eq(LESSON_ID), any(), eq(USER_ID));
        }

        @Test
        @DisplayName("Delegates deletion to ActivityCommandService (no direct decrement)")
        void delegatesDeletionToCommandService() {
            ru.ildar.schoolpoint.education.domain.model.Activity activity =
                    mock(ru.ildar.schoolpoint.education.domain.model.Activity.class);
            when(editableStructureService.resolveActivity(LESSON_ID, 1L, USER_ID)).thenReturn(activity);
            when(activityCommandService.delete(activity, USER_ID)).thenReturn(activity);

            activityService.delete(LESSON_ID, 1L, USER_ID);

            verify(activityCommandService).delete(activity, USER_ID);
            verify(exercisePersistencePort, never()).decrementUsageCount(any(), any());
        }

        @Test
        @DisplayName("No direct decrement when deleting activity without exerciseId")
        void noDecrementWithoutExerciseId() {
            ru.ildar.schoolpoint.education.domain.model.Activity activity =
                    mock(ru.ildar.schoolpoint.education.domain.model.Activity.class);
            when(editableStructureService.resolveActivity(LESSON_ID, 1L, USER_ID)).thenReturn(activity);
            when(activityCommandService.delete(activity, USER_ID)).thenReturn(activity);

            activityService.delete(LESSON_ID, 1L, USER_ID);

            verify(activityCommandService).delete(activity, USER_ID);
            verify(exercisePersistencePort, never()).decrementUsageCount(any(), any());
        }
    }
}
