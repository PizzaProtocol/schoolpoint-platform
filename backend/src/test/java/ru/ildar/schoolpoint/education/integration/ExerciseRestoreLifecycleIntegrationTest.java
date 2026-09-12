package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Integration tests for Exercise restore lifecycle:
 * unarchive (ARCHIVED → DRAFT) and restoreDeleted (isDeleted → false).
 *
 * <p>Verifies:
 * <ul>
 *   <li>Domain invariant: restoreDeleted rejects non-deleted exercises</li>
 *   <li>Cross-tenant isolation: deleted exercise from School B not accessible by School A</li>
 *   <li>System exercise restore requires system admin permissions</li>
 *   <li>Happy path: deleted school exercise successfully restored</li>
 * </ul>
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Restore Lifecycle")
class ExerciseRestoreLifecycleIntegrationTest {

    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private TopicPersistencePort topicPersistencePort;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private ExerciseMapper exerciseMapper;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private TagRepository tagRepository;

    private ExerciseCommandService commandService;

    private static final Long SCHOOL_A_ID = 100L;
    private static final Long SCHOOL_B_ID = 200L;
    private static final Long SCHOOL_USER_ID = 2L;
    private static final Long SYSTEM_ADMIN_ID = 1L;

    private static final Long EXERCISE_DELETED_SCHOOL_A = 1001L;
    private static final Long EXERCISE_DELETED_SCHOOL_B = 1002L;
    private static final Long EXERCISE_DELETED_SYSTEM = 1003L;
    private static final Long EXERCISE_ACTIVE_SCHOOL_A = 1004L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(
                exercisePersistencePort, topicPersistencePort,
                subjectRepository, exerciseMapper, schoolContext, permissionResolver,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                programGradeSubjectRepository, programGradeRepository, tagRepository);
    }

    // ─── Helper methods ──────────────────────────────────────────────────

    private void stubSchoolContext(Long schoolId) {
        if (schoolId != null) {
            SchoolContextData schoolData = mock(SchoolContextData.class);
            lenient().when(schoolData.id()).thenReturn(schoolId);
            lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
        } else {
            lenient().when(schoolContext.getCurrent()).thenReturn(Optional.empty());
        }
    }

    private Exercise mockDeletedExercise(Long id, Long schoolId) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(id);
        lenient().when(exercise.getSchoolId()).thenReturn(schoolId);
        lenient().when(exercise.isDeleted()).thenReturn(true);
        lenient().when(exercise.getVersion()).thenReturn(1L);
        return exercise;
    }

    private Exercise mockActiveExercise(Long id, Long schoolId) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(id);
        lenient().when(exercise.getSchoolId()).thenReturn(schoolId);
        lenient().when(exercise.isDeleted()).thenReturn(false);
        lenient().when(exercise.getVersion()).thenReturn(1L);
        return exercise;
    }

    private void stubSystemAdminPermissions() {
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_EDIT", "SYSTEM_ADMIN_EDIT")).thenReturn(true);
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_DELETE", "SYSTEM_ADMIN_DELETE")).thenReturn(true);
    }

    private void stubNoSystemAdminPermissions() {
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_EDIT", "SYSTEM_ADMIN_EDIT")).thenReturn(false);
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_DELETE", "SYSTEM_ADMIN_DELETE")).thenReturn(false);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 1: restore_deleted_schoolExercise_success
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Happy Path: Restore deleted school exercise")
    class RestoreDeletedSchoolExercise {

        @Test
        @DisplayName("Deleted school exercise → DRAFT")
        void restoreDeleted_exerciseInDRAFT() {
            stubSchoolContext(SCHOOL_A_ID);
            Exercise deleted = mockDeletedExercise(EXERCISE_DELETED_SCHOOL_A, SCHOOL_A_ID);
            when(exercisePersistencePort.findDeletedByIdAndSchoolId(EXERCISE_DELETED_SCHOOL_A, SCHOOL_A_ID))
                    .thenReturn(Optional.of(deleted));
            when(exercisePersistencePort.save(any())).thenReturn(deleted);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            commandService.restoreDeleted(EXERCISE_DELETED_SCHOOL_A, SCHOOL_USER_ID);

            verify(deleted).restoreDeleted(SCHOOL_USER_ID);
            verify(exercisePersistencePort).save(deleted);
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 2: restore_active_exercise_fails
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Invariant: Restore active exercise fails")
    class RestoreActiveExerciseFails {

        @Test
        @DisplayName("restoreDeleted on non-deleted exercise → BusinessException")
        void restoreDeleted_activeExercise_throwsBusinessException() {
            stubSchoolContext(SCHOOL_A_ID);
            Exercise active = mockActiveExercise(EXERCISE_ACTIVE_SCHOOL_A, SCHOOL_A_ID);
            when(exercisePersistencePort.findDeletedByIdAndSchoolId(EXERCISE_ACTIVE_SCHOOL_A, SCHOOL_A_ID))
                    .thenReturn(Optional.of(active));

            assertThatThrownBy(() -> commandService.restoreDeleted(EXERCISE_ACTIVE_SCHOOL_A, SCHOOL_USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Only deleted exercises can be restored");
        }

        @Test
        @DisplayName("restoreDeleted on non-existent ID → NotFoundException")
        void restoreDeleted_nonExistent_throwsNotFound() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findDeletedByIdAndSchoolId(999999L, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.restoreDeleted(999999L, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Deleted exercise not found");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 3: restore_deleted_crossTenant_fails
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Cross-Tenant: School A cannot restore School B exercise")
    class RestoreDeletedCrossTenantFails {

        @Test
        @DisplayName("School A context → findDeletedByIdAndSchoolId returns empty for School B exercise")
        void restoreDeleted_crossTenant_throwsNotFound() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findDeletedByIdAndSchoolId(EXERCISE_DELETED_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.restoreDeleted(EXERCISE_DELETED_SCHOOL_B, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Deleted exercise not found");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Scenario 4: restore_deleted_systemExercise_requires_systemAdmin
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("System Exercise Restore requires System Admin")
    class RestoreDeletedSystemExercise {

        @Test
        @DisplayName("School user → 403 AccessDeniedException")
        void restoreDeleted_systemExercise_schoolUser_throwsAccessDenied() {
            stubSchoolContext(SCHOOL_A_ID);
            stubNoSystemAdminPermissions();
            Exercise systemDeleted = mockDeletedExercise(EXERCISE_DELETED_SYSTEM, null);
            when(exercisePersistencePort.findDeletedByIdAndSchoolId(EXERCISE_DELETED_SYSTEM, SCHOOL_A_ID))
                    .thenReturn(Optional.of(systemDeleted));

            assertThatThrownBy(() -> commandService.restoreDeleted(EXERCISE_DELETED_SYSTEM, SCHOOL_USER_ID))
                    .isInstanceOf(AccessDeniedException.class)
                    .hasMessageContaining("System exercises are read-only");
        }

        @Test
        @DisplayName("System Admin → success")
        void restoreDeleted_systemExercise_systemAdmin_success() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            Exercise systemDeleted = mockDeletedExercise(EXERCISE_DELETED_SYSTEM, null);
            when(exercisePersistencePort.findDeletedByIdAndSchoolId(EXERCISE_DELETED_SYSTEM, null))
                    .thenReturn(Optional.of(systemDeleted));
            when(exercisePersistencePort.save(any())).thenReturn(systemDeleted);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            commandService.restoreDeleted(EXERCISE_DELETED_SYSTEM, SYSTEM_ADMIN_ID);

            verify(systemDeleted).restoreDeleted(SYSTEM_ADMIN_ID);
            verify(exercisePersistencePort).save(systemDeleted);
        }
    }
}
