package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ActivityType;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Unit tests for {@link ActivityCommandService} exercise linkage management.
 *
 * <p>Verifies usageCount synchronization and FK mutation semantics:
 * <ul>
 *   <li>Update: exercise change (A → B, A → null, null → B, A → A)</li>
 *   <li>Update: rollback on increment failure</li>
 *   <li>Delete: with/without exercise attachment</li>
 * </ul>
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ActivityCommandService: Exercise Linkage & UsageCount Management")
class ActivityCommandServiceExerciseLinkageTest {

    @Mock
    private ActivityValidationService activityValidationService;
    @Mock
    private ActivityFactory activityFactory;
    @Mock
    private ActivityPersistenceService activityPersistenceService;
    @Mock
    private ActivityReorderService activityReorderService;
    @Mock
    private ActivityOperationLogger activityOperationLogger;
    @Mock
    private ExerciseCommandService exerciseCommandService;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private ExerciseSnapshotFactory exerciseSnapshotFactory;
    @Mock
    private ExerciseReferenceRepository exerciseReferenceRepository;

    @InjectMocks
    private ActivityCommandService activityCommandService;

    private static final Long USER_ID = 1L;
    private static final Long EXERCISE_A = 100L;
    private static final Long EXERCISE_B = 200L;
    private static final Long SCHOOL_ID = 42L;

    private Activity activityWithExercise(Long exerciseId) {
        Activity activity = mock(Activity.class);
        lenient().when(activity.getExerciseId()).thenReturn(exerciseId);
        return activity;
    }

    private ActivityUpdateRequest updateRequest(Long exerciseId) {
        return new ActivityUpdateRequest(
                "Title", "Desc", "QUIZ",
                null, null, exerciseId, null, null, 1);
    }

    private ActivityPatchRequest patchRequest(Long exerciseId) {
        ActivityPatchRequest request = new ActivityPatchRequest();
        if (exerciseId != null) {
            request.setExerciseId(exerciseId);
        }
        return request;
    }

    private Exercise exerciseMock(ExerciseStatus status, boolean isDeleted) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getStatus()).thenReturn(status);
        lenient().when(exercise.isDeleted()).thenReturn(isDeleted);
        return exercise;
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

    /**
     * Stubs the snapshot creation flow for exercise attachment.
     * Must be called in tests that attach exercises.
     */
    private void stubSnapshotCreation(Long exerciseId, Long schoolId) {
        Exercise exerciseForSnapshot = exerciseMock(ExerciseStatus.PUBLISHED, false);
        when(exercisePersistencePort.findByIdAndSchoolIdWithQuestions(exerciseId, schoolId))
                .thenReturn(Optional.of(exerciseForSnapshot));
        when(exerciseSnapshotFactory.buildSnapshot(exerciseForSnapshot))
                .thenReturn(mock(ru.ildar.schoolpoint.education.domain.model.ExerciseSnapshotV1.class));
        when(exerciseSnapshotFactory.serialize(any()))
                .thenReturn("{}");
        lenient().when(exerciseReferenceRepository.findActiveByActivityId(anyLong()))
                .thenReturn(Optional.empty());
        when(exerciseReferenceRepository.save(any()))
                .thenReturn(mock(ru.ildar.schoolpoint.education.domain.model.ExerciseReference.class));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Update Lifecycle
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Update - Exercise Reassignment")
    class UpdateExerciseReassignment {

        @Test
        @DisplayName("A → B: validates B, decrements A, increments B, sets exerciseId, saves")
        void update_reassignExercise_A_to_B_decrementsA_and_incrementsB() {
            stubSchoolContext(SCHOOL_ID);
            Exercise publishedExercise = exerciseMock(ExerciseStatus.PUBLISHED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(publishedExercise));
            stubSnapshotCreation(EXERCISE_B, SCHOOL_ID);
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID);

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService).decrementUsageCount(EXERCISE_A);
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            verify(activity).setExerciseId(EXERCISE_B);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("A → null: decrements A, no increment, sets null, saves")
        void update_detachExercise_A_to_null_decrementsA_only() {
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(null), USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_A);
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activity).setExerciseId(null);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("null → B: validates B, no decrement, increments B, sets B, saves")
        void update_attachExercise_null_to_B_incrementsB_only() {
            stubSchoolContext(SCHOOL_ID);
            Exercise publishedExercise = exerciseMock(ExerciseStatus.PUBLISHED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(publishedExercise));
            stubSnapshotCreation(EXERCISE_B, SCHOOL_ID);
            Activity activity = activityWithExercise(null);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID);

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            verify(activity).setExerciseId(EXERCISE_B);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("A → A: no counter interactions, saves")
        void update_unchangedExercise_A_to_A_noInteractions() {
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_A), USER_ID);

            verifyNoInteractions(exerciseCommandService);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("A → B: increment fails → validation passed, decrement rolled back, save aborted")
        void update_whenIncrementFails_throwsAndAbortsSave() {
            stubSchoolContext(SCHOOL_ID);
            Exercise publishedExercise = exerciseMock(ExerciseStatus.PUBLISHED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(publishedExercise));
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            doThrow(new NotFoundException("Exercise not found or inaccessible: " + EXERCISE_B))
                    .when(exerciseCommandService).incrementUsageCount(EXERCISE_B);

            assertThatThrownBy(() ->
                    activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Exercise not found or inaccessible");

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_A);
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            verify(activityPersistenceService, never()).save(any());
            verify(activityOperationLogger, never()).updated(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Exercise Validation on Update/Patch
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Update - Exercise Validation")
    class UpdateExerciseValidation {

        @Test
        @DisplayName("Throws BusinessException when trying to attach archived exercise — no mutations")
        void update_throwsWhenExerciseIsArchived() {
            stubSchoolContext(SCHOOL_ID);
            Exercise archivedExercise = exerciseMock(ExerciseStatus.ARCHIVED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(archivedExercise));

            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);

            assertThatThrownBy(() ->
                    activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot attach archived exercise");

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("Throws BusinessException when trying to attach deleted exercise — no mutations")
        void update_throwsWhenExerciseIsDeleted() {
            stubSchoolContext(SCHOOL_ID);
            Exercise deletedExercise = exerciseMock(ExerciseStatus.PUBLISHED, true);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(deletedExercise));

            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);

            assertThatThrownBy(() ->
                    activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Exercise is deleted");

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("Throws NotFoundException when exercise not found or inaccessible — no mutations")
        void update_throwsWhenExerciseNotFound() {
            stubSchoolContext(SCHOOL_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.empty());

            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);

            assertThatThrownBy(() ->
                    activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Exercise not found or inaccessible");

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("Allows attaching PUBLISHED exercise")
        void update_allowsPublishedExercise() {
            stubSchoolContext(SCHOOL_ID);
            Exercise publishedExercise = exerciseMock(ExerciseStatus.PUBLISHED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(publishedExercise));
            stubSnapshotCreation(EXERCISE_B, SCHOOL_ID);
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID);

            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            verify(activity).setExerciseId(EXERCISE_B);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("Allows attaching DRAFT exercise")
        void update_allowsDraftExercise() {
            stubSchoolContext(SCHOOL_ID);
            Exercise draftExercise = exerciseMock(ExerciseStatus.DRAFT, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(draftExercise));
            stubSnapshotCreation(EXERCISE_B, SCHOOL_ID);
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID);

            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            verify(activity).setExerciseId(EXERCISE_B);
            verify(activityPersistenceService).save(activity);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Patch - Exercise Validation
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Patch - Exercise Validation")
    class PatchExerciseValidation {

        @Test
        @DisplayName("Throws BusinessException when trying to patch with archived exercise — no mutations")
        void patch_throwsWhenExerciseIsArchived() {
            stubSchoolContext(SCHOOL_ID);
            Exercise archivedExercise = exerciseMock(ExerciseStatus.ARCHIVED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(archivedExercise));

            Activity activity = activityWithExercise(EXERCISE_A);
            ActivityPatchRequest request = patchRequest(EXERCISE_B);

            assertThatThrownBy(() ->
                    activityCommandService.patch(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot attach archived exercise");

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("Throws BusinessException when trying to patch with deleted exercise — no mutations")
        void patch_throwsWhenExerciseIsDeleted() {
            stubSchoolContext(SCHOOL_ID);
            Exercise deletedExercise = exerciseMock(ExerciseStatus.PUBLISHED, true);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(deletedExercise));

            Activity activity = activityWithExercise(EXERCISE_A);
            ActivityPatchRequest request = patchRequest(EXERCISE_B);

            assertThatThrownBy(() ->
                    activityCommandService.patch(activity, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Exercise is deleted");

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("Allows patching with PUBLISHED exercise")
        void patch_allowsPublishedExercise() {
            stubSchoolContext(SCHOOL_ID);
            Exercise publishedExercise = exerciseMock(ExerciseStatus.PUBLISHED, false);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID))
                    .thenReturn(Optional.of(publishedExercise));
            stubSnapshotCreation(EXERCISE_B, SCHOOL_ID);
            Activity activity = activityWithExercise(EXERCISE_A);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.patch(activity, patchRequest(EXERCISE_B), USER_ID);

            verify(exercisePersistencePort).findByIdAndSchoolId(EXERCISE_B, SCHOOL_ID);
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            verify(activity).setExerciseId(EXERCISE_B);
            verify(activityPersistenceService).save(activity);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Delete Lifecycle
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Delete")
    class Delete {

        @Test
        @DisplayName("With exercise: decrements usageCount, marks deleted, saves")
        void delete_withExercise_decrementsUsageCountAndSaves() {
            Activity activity = activityWithExercise(EXERCISE_A);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.delete(activity, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_A);
            verify(activity).markDeleted(USER_ID);
            verify(activityPersistenceService).save(activity);
            verify(activityOperationLogger).deleted(activity);
        }

        @Test
        @DisplayName("Without exercise: no counter interaction, marks deleted, saves")
        void delete_withoutExercise_skipsUsageCountAndSaves() {
            Activity activity = activityWithExercise(null);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.delete(activity, USER_ID);

            verifyNoInteractions(exerciseCommandService);
            verify(activity).markDeleted(USER_ID);
            verify(activityPersistenceService).save(activity);
            verify(activityOperationLogger).deleted(activity);
        }

        @Test
        @DisplayName("With soft-deleted exercise: decrement NotFound is ignored, activity still deleted")
        void delete_withDeletedExercise_ignoresDecrementNotFound() {
            Activity activity = activityWithExercise(EXERCISE_A);
            doThrow(new NotFoundException("Exercise not found or inaccessible: " + EXERCISE_A))
                    .when(exerciseCommandService).decrementUsageCount(EXERCISE_A);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.delete(activity, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_A);
            verify(activity).markDeleted(USER_ID);
            verify(activityPersistenceService).save(activity);
            verify(activityOperationLogger).deleted(activity);
        }
    }
}
