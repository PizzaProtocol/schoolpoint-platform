package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ActivityType;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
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

    @InjectMocks
    private ActivityCommandService activityCommandService;

    private static final Long USER_ID = 1L;
    private static final Long EXERCISE_A = 100L;
    private static final Long EXERCISE_B = 200L;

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

    // ═══════════════════════════════════════════════════════════════════════
    // Update Lifecycle
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Update - Exercise Reassignment")
    class UpdateExerciseReassignment {

        @Test
        @DisplayName("A → B: decrements A, increments B, sets exerciseId, saves")
        void update_reassignExercise_A_to_B_decrementsA_and_incrementsB() {
            Activity activity = activityWithExercise(EXERCISE_A);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID);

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
            assertThat(activity.getExerciseId()).isNull();
            verify(activityPersistenceService).save(activity);
        }

        @Test
        @DisplayName("null → B: no decrement, increments B, sets B, saves")
        void update_attachExercise_null_to_B_incrementsB_only() {
            Activity activity = activityWithExercise(null);
            lenient().when(activityFactory.parseActivityType(any())).thenReturn(ActivityType.QUIZ);
            when(activityPersistenceService.save(activity)).thenReturn(activity);

            activityCommandService.update(activity, updateRequest(EXERCISE_B), USER_ID);

            verify(exerciseCommandService, never()).decrementUsageCount(anyLong());
            verify(exerciseCommandService).incrementUsageCount(EXERCISE_B);
            assertThat(activity.getExerciseId()).isEqualTo(EXERCISE_B);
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
        @DisplayName("A → B: increment fails → save aborted, exception propagated")
        void update_whenIncrementFails_throwsAndAbortsSave() {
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
    }
}
