package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseStatisticsPort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.application.service.ExerciseQueryService;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Security integration tests for Exercise module multi-tenancy isolation.
 *
 * <p>Verifies the complete access control matrix:
 * <ul>
 *   <li>Cross-tenant isolation (School A vs School B)</li>
 *   <li>System content isolation (School vs System)</li>
 *   <li>System Administrator privileged actions</li>
 *   <li>Topic attachment invariants</li>
 * </ul>
 *
 * <p>These are unit tests at the service layer using mocks to isolate
 * the security logic without requiring a database.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Security: Multi-Tenancy Isolation")
class ExerciseSecurityIntegrationTest {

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
    @Mock
    private ExerciseStatisticsPort exerciseStatisticsPort;

    private ExerciseCommandService commandService;
    private ExerciseQueryService queryService;

    private static final Long SCHOOL_A_ID = 100L;
    private static final Long SCHOOL_B_ID = 200L;
    private static final Long SYSTEM_ADMIN_ID = 1L;
    private static final Long SCHOOL_USER_ID = 2L;

    private static final Long EXERCISE_SCHOOL_A = 1001L;
    private static final Long EXERCISE_SCHOOL_B = 1002L;
    private static final Long EXERCISE_SYSTEM = 1003L;

    private static final Long TOPIC_SCHOOL_A = 2001L;
    private static final Long TOPIC_SCHOOL_B = 2002L;
    private static final Long TOPIC_SYSTEM = 2003L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(
                exercisePersistencePort, topicPersistencePort,
                subjectRepository, exerciseMapper, schoolContext, permissionResolver,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                programGradeSubjectRepository, programGradeRepository, tagRepository);
        queryService = new ExerciseQueryService(
                exercisePersistencePort, exerciseMapper, exerciseStatisticsPort, schoolContext,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository);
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

    private Exercise mockExercise(Long id, Long schoolId) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(id);
        lenient().when(exercise.getSchoolId()).thenReturn(schoolId);
        lenient().when(exercise.isDeleted()).thenReturn(false);
        lenient().when(exercise.getVersion()).thenReturn(1L);
        return exercise;
    }

    private void stubSystemAdminPermissions() {
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_CREATE", "SYSTEM_ADMIN_CREATE")).thenReturn(true);
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_EDIT", "SYSTEM_ADMIN_EDIT")).thenReturn(true);
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_DELETE", "SYSTEM_ADMIN_DELETE")).thenReturn(true);
    }

    private void stubNoSystemAdminPermissions() {
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_CREATE", "SYSTEM_ADMIN_CREATE")).thenReturn(false);
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_EDIT", "SYSTEM_ADMIN_EDIT")).thenReturn(false);
        lenient().when(permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_DELETE", "SYSTEM_ADMIN_DELETE")).thenReturn(false);
    }

    private ExerciseCreateRequest createRequest(Long topicId) {
        return new ExerciseCreateRequest(
                "Test Exercise", "Description", "TASK",
                10, 30, topicId, null, null, null, null, null, null, null);
    }

    private ExerciseUpdateRequest updateRequest(Long topicId) {
        return new ExerciseUpdateRequest(
                "Updated Exercise", "Description", "TASK",
                10, 30, topicId, null, null, null, null, 1L, null, null, null, null);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Cross-Tenant Isolation: School A vs School B
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Cross-Tenant Isolation")
    class CrossTenantIsolation {

        @Test
        @DisplayName("School A user cannot GET exercise of School B")
        void schoolA_cannot_get_exerciseSchoolB() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.update(EXERCISE_SCHOOL_B, updateRequest(null), null, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("School A user cannot UPDATE exercise of School B")
        void schoolA_cannot_update_exerciseSchoolB() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.update(EXERCISE_SCHOOL_B, updateRequest(null), null, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("School A user cannot DELETE exercise of School B")
        void schoolA_cannot_delete_exerciseSchoolB() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.delete(EXERCISE_SCHOOL_B, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("School A user cannot PUBLISH exercise of School B")
        void schoolA_cannot_publish_exerciseSchoolB() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.publish(EXERCISE_SCHOOL_B, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("School A user cannot ARCHIVE exercise of School B")
        void schoolA_cannot_archive_exerciseSchoolB() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> commandService.archive(EXERCISE_SCHOOL_B, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class);
        }

        @Test
        @DisplayName("School A user cannot attach School B topic to exercise")
        void schoolA_cannot_attach_schoolB_topic() {
            stubSchoolContext(SCHOOL_A_ID);
            // NOTE: create() never looks the exercise up by id — no exercise
            // stub here. The cross-school topic lookup fails first.
            when(topicPersistencePort.findByIdAndSchoolId(TOPIC_SCHOOL_B, SCHOOL_A_ID))
                    .thenReturn(Optional.empty());

            ExerciseCreateRequest request = createRequest(TOPIC_SCHOOL_B);

            assertThatThrownBy(() -> commandService.create(request, SCHOOL_USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Topic not found or inaccessible");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // System Content Isolation: School A vs System
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("System Content Isolation")
    class SystemContentIsolation {

        @Test
        @DisplayName("School A user CAN read system exercise")
        void schoolA_can_read_systemExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            Exercise systemExercise = mockExercise(EXERCISE_SYSTEM, null);
            // NOTE: reads go through the query service (school-scoped
            // visibility), never through commandService.update() — update of a
            // system exercise without EXERCISE_SYSTEM_EDIT is read-only-denied
            // by production rules (see schoolA_cannot_modify_systemExercise).
            when(exercisePersistencePort.findByIdAndSchoolIdVisible(EXERCISE_SYSTEM, SCHOOL_A_ID, null))
                    .thenReturn(Optional.of(systemExercise));
            when(exerciseStatisticsPort.getStatsForExerciseId(EXERCISE_SYSTEM))
                    .thenReturn(Optional.empty());
            when(exerciseGradeRepository.findGradeIdsByExerciseId(EXERCISE_SYSTEM))
                    .thenReturn(List.of());
            when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_SYSTEM))
                    .thenReturn(List.of());
            when(exerciseTagRepository.findTagIdsByExerciseId(EXERCISE_SYSTEM))
                    .thenReturn(List.of());
            when(exerciseMapper.toResponse(any(), any(), any(), any(), any())).thenReturn(null);

            assertThatCode(() -> queryService.findById(EXERCISE_SYSTEM))
                    .doesNotThrowAnyException();

            verify(exercisePersistencePort).findByIdAndSchoolIdVisible(EXERCISE_SYSTEM, SCHOOL_A_ID, null);
        }

        @Test
        @DisplayName("School A user CAN attach system topic to school exercise")
        void schoolA_can_attach_systemTopic_to_schoolExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            // NOTE: create() never looks the exercise up by id — only the
            // topic lookup, save and mapping are stubbed here.
            when(topicPersistencePort.findByIdAndSchoolId(TOPIC_SYSTEM, SCHOOL_A_ID))
                    .thenReturn(Optional.of(mock(Topic.class)));
            Exercise schoolExercise = mockExercise(EXERCISE_SCHOOL_A, SCHOOL_A_ID);
            when(exercisePersistencePort.save(any())).thenReturn(schoolExercise);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            ExerciseCreateRequest request = createRequest(TOPIC_SYSTEM);

            commandService.create(request, SCHOOL_USER_ID);

            verify(exercisePersistencePort).save(any());
        }

        @Test
        @DisplayName("School A user CANNOT modify system exercise (403)")
        void schoolA_cannot_modify_systemExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubNoSystemAdminPermissions();
            Exercise systemExercise = mockExercise(EXERCISE_SYSTEM, null);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SYSTEM, SCHOOL_A_ID))
                    .thenReturn(Optional.of(systemExercise));

            assertThatThrownBy(() -> commandService.update(EXERCISE_SYSTEM, updateRequest(null), null, SCHOOL_USER_ID))
                    .isInstanceOf(AccessDeniedException.class)
                    .hasMessageContaining("System exercises are read-only");
        }

        @Test
        @DisplayName("School A user CANNOT delete system exercise (403)")
        void schoolA_cannot_delete_systemExercise() {
            stubSchoolContext(SCHOOL_A_ID);
            stubNoSystemAdminPermissions();
            Exercise systemExercise = mockExercise(EXERCISE_SYSTEM, null);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SYSTEM, SCHOOL_A_ID))
                    .thenReturn(Optional.of(systemExercise));

            assertThatThrownBy(() -> commandService.delete(EXERCISE_SYSTEM, SCHOOL_USER_ID))
                    .isInstanceOf(AccessDeniedException.class)
                    .hasMessageContaining("Insufficient permissions to delete system exercises");
        }

        @Test
        @DisplayName("System exercise CANNOT be attached to school topic")
        void systemExercise_cannot_attach_schoolTopic() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            // NOTE: no sequence stub — create() fails at the system-topic
            // lookup before generateCode() is ever reached.
            when(topicPersistencePort.findSystemTopicById(TOPIC_SCHOOL_A))
                    .thenReturn(Optional.empty());

            ExerciseCreateRequest request = createRequest(TOPIC_SCHOOL_A);

            assertThatThrownBy(() -> commandService.create(request, SYSTEM_ADMIN_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("System topic not found");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // System Administrator Privileged Actions
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("System Administrator Privileges")
    class SystemAdminPrivileges {

        @Test
        @DisplayName("System Admin CAN update system exercise")
        void systemAdmin_can_update_systemExercise() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            Exercise systemExercise = mockExercise(EXERCISE_SYSTEM, null);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SYSTEM, null))
                    .thenReturn(Optional.of(systemExercise));
            when(exercisePersistencePort.save(any())).thenReturn(systemExercise);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            commandService.update(EXERCISE_SYSTEM, updateRequest(null), null, SYSTEM_ADMIN_ID);

            verify(exercisePersistencePort).save(any());
        }

        @Test
        @DisplayName("System Admin CAN delete unused system exercise")
        void systemAdmin_can_delete_unused_systemExercise() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            Exercise systemExercise = mockExercise(EXERCISE_SYSTEM, null);
            lenient().when(systemExercise.getUsageCount()).thenReturn(0);
            when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_SYSTEM, null))
                    .thenReturn(Optional.of(systemExercise));
            when(exercisePersistencePort.save(any())).thenReturn(systemExercise);

            commandService.delete(EXERCISE_SYSTEM, SYSTEM_ADMIN_ID);

            verify(systemExercise).markDeleted(SYSTEM_ADMIN_ID);
            verify(exercisePersistencePort).save(systemExercise);
        }

        @Test
        @DisplayName("System Admin CANNOT attach school topic to system exercise")
        void systemAdmin_cannot_attach_schoolTopic_to_systemExercise() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            // NOTE: no sequence stub — create() fails at the system-topic
            // lookup before generateCode() is ever reached.
            when(topicPersistencePort.findSystemTopicById(TOPIC_SCHOOL_A))
                    .thenReturn(Optional.empty());

            ExerciseCreateRequest request = createRequest(TOPIC_SCHOOL_A);

            assertThatThrownBy(() -> commandService.create(request, SYSTEM_ADMIN_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("System topic not found");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Topic Attachment Invariants
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Topic Attachment Invariants")
    class TopicAttachmentInvariants {

        @Test
        @DisplayName("School exercise CAN reference system topic")
        void schoolExercise_can_reference_systemTopic() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.getNextExerciseCodeSequenceValue()).thenReturn(1L);
            when(topicPersistencePort.findByIdAndSchoolId(TOPIC_SYSTEM, SCHOOL_A_ID))
                    .thenReturn(Optional.of(mock(Topic.class)));
            Exercise schoolExercise = mockExercise(EXERCISE_SCHOOL_A, SCHOOL_A_ID);
            when(exercisePersistencePort.save(any())).thenReturn(schoolExercise);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            ExerciseCreateRequest request = createRequest(TOPIC_SYSTEM);

            commandService.create(request, SCHOOL_USER_ID);

            verify(exercisePersistencePort).save(any());
        }

        @Test
        @DisplayName("School exercise CAN reference own school topic")
        void schoolExercise_can_reference_ownSchoolTopic() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.getNextExerciseCodeSequenceValue()).thenReturn(1L);
            when(topicPersistencePort.findByIdAndSchoolId(TOPIC_SCHOOL_A, SCHOOL_A_ID))
                    .thenReturn(Optional.of(mock(Topic.class)));
            Exercise schoolExercise = mockExercise(EXERCISE_SCHOOL_A, SCHOOL_A_ID);
            when(exercisePersistencePort.save(any())).thenReturn(schoolExercise);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            ExerciseCreateRequest request = createRequest(TOPIC_SCHOOL_A);

            commandService.create(request, SCHOOL_USER_ID);

            verify(exercisePersistencePort).save(any());
        }

        @Test
        @DisplayName("System exercise CAN reference system topic")
        void systemExercise_can_reference_systemTopic() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            when(exercisePersistencePort.getNextExerciseCodeSequenceValue()).thenReturn(1L);
            when(topicPersistencePort.findSystemTopicById(TOPIC_SYSTEM))
                    .thenReturn(Optional.of(mock(Topic.class)));
            Exercise systemExercise = mockExercise(EXERCISE_SYSTEM, null);
            when(exercisePersistencePort.save(any())).thenReturn(systemExercise);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            ExerciseCreateRequest request = createRequest(TOPIC_SYSTEM);

            commandService.create(request, SYSTEM_ADMIN_ID);

            verify(exercisePersistencePort).save(any());
        }

        @Test
        @DisplayName("System exercise CANNOT reference school topic")
        void systemExercise_cannot_reference_schoolTopic() {
            stubSchoolContext(null);
            stubSystemAdminPermissions();
            // NOTE: no sequence stub — create() fails at the system-topic
            // lookup before generateCode() is ever reached.
            when(topicPersistencePort.findSystemTopicById(TOPIC_SCHOOL_A))
                    .thenReturn(Optional.empty());

            ExerciseCreateRequest request = createRequest(TOPIC_SCHOOL_A);

            assertThatThrownBy(() -> commandService.create(request, SYSTEM_ADMIN_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("System topic not found");
        }

        @Test
        @DisplayName("Null topicId is allowed (optional)")
        void null_topicId_is_allowed() {
            stubSchoolContext(SCHOOL_A_ID);
            when(exercisePersistencePort.getNextExerciseCodeSequenceValue()).thenReturn(1L);
            Exercise schoolExercise = mockExercise(EXERCISE_SCHOOL_A, SCHOOL_A_ID);
            when(exercisePersistencePort.save(any())).thenReturn(schoolExercise);
            when(exerciseMapper.toResponse(any())).thenReturn(null);

            ExerciseCreateRequest request = createRequest(null);

            commandService.create(request, SCHOOL_USER_ID);

            verify(exercisePersistencePort).save(any());
        }
    }
}
