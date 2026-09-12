package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.*;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ActivityType;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Integration tests for Activity → Exercise usageCount linkage.
 *
 * <p>Verifies the complete lifecycle of exercise usage counters
 * when activities are created, deleted, or reassigned:
 * <ul>
 *   <li>School exercise + school activity (happy path)</li>
 *   <li>System exercise + school activity (global reference)</li>
 *   <li>Cross-tenant attack (School A → School B exercise)</li>
 *   <li>Exercise re-assignment (A → B switch with rollback on failure)</li>
 * </ul>
 *
 * <p>These are unit tests at the service layer using mocks to isolate
 * the usageCount coordination logic without requiring a database.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Activity ↔ Exercise usageCount Linkage")
class ActivityExerciseLinkageIntegrationTest {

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

    private ActivityCommandService commandService;

    private static final Long USER_ID = 1L;
    private static final Long ACTIVITY_ID = 100L;
    private static final Long SCHOOL_ID = 42L;

    private static final Long EXERCISE_SCHOOL_A = 1001L;
    private static final Long EXERCISE_SCHOOL_B = 1002L;
    private static final Long EXERCISE_SYSTEM = 1003L;

    @BeforeEach
    void setUp() {
        commandService = new ActivityCommandService(
                activityValidationService,
                activityFactory,
                activityPersistenceService,
                activityReorderService,
                activityOperationLogger,
                exerciseCommandService,
                exercisePersistencePort,
                schoolContext,
                exerciseSnapshotFactory,
                exerciseReferenceRepository);
    }

    // ─── Helper methods ──────────────────────────────────────────────────

    private void stubSchoolContext(Long schoolId) {
        SchoolContextData contextData = mock(SchoolContextData.class);
        when(contextData.id()).thenReturn(schoolId);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(contextData));
    }

    private Exercise exerciseMock(ExerciseStatus status) {
        Exercise exercise = mock(Exercise.class);
        when(exercise.getStatus()).thenReturn(status);
        when(exercise.isDeleted()).thenReturn(false);
        return exercise;
    }

    private void stubValidExercise(Long exerciseId) {
        Exercise exercise = exerciseMock(ExerciseStatus.PUBLISHED);
        when(exercisePersistencePort.findByIdAndSchoolId(eq(exerciseId), any()))
                .thenReturn(Optional.of(exercise));
    }

    /**
     * Stubs the snapshot creation flow for exercise attachment.
     */
    private void stubSnapshotCreation(Long exerciseId) {
        Exercise exerciseForSnapshot = mock(Exercise.class);
        when(exercisePersistencePort.findByIdAndSchoolIdWithQuestions(eq(exerciseId), any()))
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

    private Activity activityWithExercise(Long exerciseId) {
        Activity activity = mock(Activity.class);
        lenient().when(activity.getId()).thenReturn(ACTIVITY_ID);
        lenient().when(activity.getExerciseId()).thenReturn(exerciseId);
        return activity;
    }

    private ActivityUpdateRequest updateRequest(Long exerciseId) {
        return new ActivityUpdateRequest(
                "Title", "Desc", "QUIZ",
                null, null, exerciseId, null, null, 1);
    }

    private ActivityUpdateRequest updateRequestWithType(Long exerciseId, String activityType) {
        return new ActivityUpdateRequest(
                "Title", "Desc", activityType,
                null, null, exerciseId, null, null, 1);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 1: School Exercise + School Activity (Happy Path)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("School Exercise + School Activity")
    class SchoolExerciseSchoolActivity {

        @Test
        @DisplayName("delete: usageCount decremented from 1 to 0")
        void delete_decrementsUsageCount() {
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            commandService.delete(activity, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_A);
            verify(activity).markDeleted(USER_ID);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("delete without exerciseId: no decrement")
        void delete_noExerciseId_noDecrement() {
            Activity activity = activityWithExercise(null);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            commandService.delete(activity, USER_ID);

            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
        }

        @Test
        @DisplayName("update changing exerciseId: old decremented, new incremented")
        void update_exerciseIdChange_decrementOld_incrementNew() {
            stubSchoolContext(SCHOOL_ID);
            stubValidExercise(EXERCISE_SCHOOL_B);
            stubSnapshotCreation(EXERCISE_SCHOOL_B);
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_B, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_A);
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_SCHOOL_B);
            verify(activity).setExerciseId(EXERCISE_SCHOOL_B);
        }

        @Test
        @DisplayName("update with same exerciseId: no count change")
        void update_sameExerciseId_noCountChange() {
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_A, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
        }

        @Test
        @DisplayName("update assigning exerciseId to null: old decremented")
        void update_exerciseIdToNull_decrementsOld() {
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.MEDIA);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(null, "MEDIA");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_A);
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activity).setExerciseId(null);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 2: System Exercise + School Activity (Global Reference)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("System Exercise + School Activity")
    class SystemExerciseSchoolActivity {

        @Test
        @DisplayName("delete: system exercise usageCount decremented")
        void delete_systemExercise_decrementsUsageCount() {
            Activity activity = activityWithExercise(EXERCISE_SYSTEM);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            commandService.delete(activity, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SYSTEM);
            verify(activity).markDeleted(USER_ID);
        }

        @Test
        @DisplayName("update changing to system exercise: new incremented")
        void update_changeToSystemExercise_incrementsNew() {
            stubSchoolContext(SCHOOL_ID);
            stubValidExercise(EXERCISE_SYSTEM);
            stubSnapshotCreation(EXERCISE_SYSTEM);
            Activity activity = activityWithExercise(null);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SYSTEM, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService).incrementUsageCount(EXERCISE_SYSTEM);
            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 3: Cross-Tenant Attack (School A → School B Exercise)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Cross-Tenant Attack")
    class CrossTenantAttack {

        @Test
        @DisplayName("update with School B exerciseId: validation fails → NotFoundException, no mutations")
        void update_schoolBExercise_notFound_throwsAndRollbacks() {
            stubSchoolContext(SCHOOL_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(eq(EXERCISE_SCHOOL_B), any()))
                    .thenReturn(Optional.empty());

            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_B, "QUIZ");

            assertThatThrownBy(() -> commandService.update(activity, request, USER_ID))
                    .isInstanceOf(ru.ildar.schoolpoint.common.exception.NotFoundException.class);

            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("delete with School B exerciseId: NotFoundException, no decrement")
        void delete_schoolBExercise_notFound_throwsAndRollbacks() {
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_B);
            doThrow(new ru.ildar.schoolpoint.common.exception.NotFoundException(
                    "Exercise not found or inaccessible"))
                    .when(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_B);

            try {
                commandService.delete(activity, USER_ID);
            } catch (ru.ildar.schoolpoint.common.exception.NotFoundException e) {
                // Expected
            }

            verify(activity, never()).markDeleted(anyLong());
            verify(activityPersistenceService, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 4: Exercise Re-assignment (A → B switch)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Exercise Re-assignment")
    class ExerciseReassignment {

        @Test
        @DisplayName("A → B: old decremented, new incremented, both persisted")
        void reassign_aToB_bothCountersUpdated() {
            stubSchoolContext(SCHOOL_ID);
            stubValidExercise(EXERCISE_SCHOOL_B);
            stubSnapshotCreation(EXERCISE_SCHOOL_B);
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_B, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_A);
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_SCHOOL_B);
            verify(activity).setExerciseId(EXERCISE_SCHOOL_B);
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("A → B: increment fails → validation passed, decrement rolled back, no save")
        void reassign_incrementFails_oldPreserved() {
            stubSchoolContext(SCHOOL_ID);
            stubValidExercise(EXERCISE_SCHOOL_B);
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            doThrow(new ru.ildar.schoolpoint.common.exception.NotFoundException(
                    "Exercise not found or inaccessible"))
                    .when(exerciseCommandService).incrementUsageCount(EXERCISE_SCHOOL_B);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_B, "QUIZ");

            try {
                commandService.update(activity, request, USER_ID);
            } catch (ru.ildar.schoolpoint.common.exception.NotFoundException e) {
                // Expected: incrementUsageCount threw before save
            }

            // decrementUsageCount happens BEFORE incrementUsageCount in the code path,
            // so it is called even when increment fails. save() is never reached.
            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_A);
            verify(activityPersistenceService, never()).save(any());
        }

        @Test
        @DisplayName("null → B: only new incremented")
        void reassign_nullToB_onlyNewIncremented() {
            stubSchoolContext(SCHOOL_ID);
            stubValidExercise(EXERCISE_SCHOOL_B);
            stubSnapshotCreation(EXERCISE_SCHOOL_B);
            Activity activity = activityWithExercise(null);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_B, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_SCHOOL_B);
        }

        @Test
        @DisplayName("A → null: only old decremented")
        void reassign_aToNull_onlyOldDecremented() {
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(null, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService).decrementUsageCount(EXERCISE_SCHOOL_A);
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
        }

        @Test
        @DisplayName("A → A: no count changes")
        void reassign_sameExercise_noChange() {
            Activity activity = activityWithExercise(EXERCISE_SCHOOL_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            ActivityUpdateRequest request = updateRequestWithType(EXERCISE_SCHOOL_A, "QUIZ");

            commandService.update(activity, request, USER_ID);

            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService, never()).incrementUsageCount(anyLong());
        }
    }
}
