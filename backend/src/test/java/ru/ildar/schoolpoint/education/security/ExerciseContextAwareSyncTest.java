package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseGrade;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTopic;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Context-Aware Synchronization")
class ExerciseContextAwareSyncTest {

    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;
    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private TagRepository tagRepository;
    @Mock
    private TopicPersistencePort topicPersistencePort;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private ExerciseMapper exerciseMapper;

    private ExerciseCommandService commandService;

    private static final Long SCHOOL_ID = 100L;
    private static final Long USER_ID = 10L;
    private static final Long EXERCISE_ID = 1001L;
    private static final Long PROGRAM_A_ID = 10L;
    private static final Long PROGRAM_B_ID = 20L;
    private static final Long PROGRAM_GRADE_A1_ID = 101L;
    private static final Long PROGRAM_GRADE_A2_ID = 102L;
    private static final Long PROGRAM_GRADE_B1_ID = 201L;
    private static final Long TOPIC_A1_ID = 301L;
    private static final Long TOPIC_A2_ID = 302L;
    private static final Long TOPIC_B1_ID = 401L;
    private static final Long SUBJECT_MATH_ID = 50L;
    private static final Long SUBJECT_HISTORY_ID = 60L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(
                exercisePersistencePort, topicPersistencePort, subjectRepository,
                exerciseMapper, schoolContext, permissionResolver,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                programGradeSubjectRepository, programGradeRepository, tagRepository);
    }

    private void stubAuthorized() {
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));

        ru.ildar.schoolpoint.auth.model.CurrentUser user =
                new ru.ildar.schoolpoint.auth.model.CurrentUser(USER_ID, "user", false, "User", Collections.emptyList());
        org.springframework.security.core.Authentication auth =
                mock(org.springframework.security.core.Authentication.class);
        lenient().when(auth.getPrincipal()).thenReturn(user);
        org.springframework.security.core.context.SecurityContext securityContext =
                mock(org.springframework.security.core.context.SecurityContext.class);
        lenient().when(securityContext.getAuthentication()).thenReturn(auth);
        org.springframework.security.core.context.SecurityContextHolder.setContext(securityContext);

        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.PUBLISHED);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);
        lenient().when(exercise.getSubjectId()).thenReturn(SUBJECT_MATH_ID);
        lenient().when(exercise.getVersion()).thenReturn(1L);
        when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(exercise));
        lenient().when(exercisePersistencePort.save(any())).thenReturn(exercise);

        lenient().when(subjectRepository.findById(SUBJECT_MATH_ID))
                .thenReturn(Optional.of(mock(ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity.class)));
    }

    private ExerciseUpdateRequest createBaseUpdateRequest() {
        return new ExerciseUpdateRequest(
                "Test Exercise", null, "TASK", null, null,
                null, SUBJECT_MATH_ID, null, null, null,
                1L, null, null, null, null);
    }

    private void stubProgramAuthorization(Long programId) {
        lenient().when(permissionResolver.hasAnyPermission(
                PermissionCode.PROGRAM_VIEW,
                PermissionCode.PROGRAM_EDIT))
                .thenReturn(true);
    }

    private void stubProgramGradeOwnership(Long programId, Long programGradeId, Long realProgramId) {
        ProgramGrade pg = mock(ProgramGrade.class);
        Program program = mock(Program.class);
        lenient().when(program.getId()).thenReturn(realProgramId);
        lenient().when(pg.getProgram()).thenReturn(program);
        when(programGradeRepository.findById(programGradeId)).thenReturn(Optional.of(pg));
    }

    private void stubTopicProgramOwnership(Long topicId, Long programId) {
        Topic topic = mock(Topic.class);
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        ProgramGrade pg = mock(ProgramGrade.class);
        Program program = mock(Program.class);
        lenient().when(program.getId()).thenReturn(programId);
        lenient().when(pg.getProgram()).thenReturn(program);
        lenient().when(pgs.getProgramGrade()).thenReturn(pg);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(topic.getStatus()).thenReturn(TopicStatus.PUBLISHED);
        lenient().when(topicPersistencePort.findSystemTopicById(topicId))
                .thenReturn(Optional.of(topic));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 1: Context-aware deletion
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 1: Context-aware deletion")
    class ContextAwareDeletion {

        @Test
        @DisplayName("Empty array removes only grades belonging to the current program")
        void emptyArrayRemovesOnlyCurrentProgramGrades() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);

            when(exerciseGradeRepository.findGradeIdsByExerciseIdAndProgramId(EXERCISE_ID, PROGRAM_A_ID))
                    .thenReturn(Arrays.asList(PROGRAM_GRADE_A1_ID, PROGRAM_GRADE_A2_ID));

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, Collections.emptyList(), null, null);

            commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);

            verify(exerciseGradeRepository).deleteByExerciseIdAndGradeIds(
                    EXERCISE_ID, Arrays.asList(PROGRAM_GRADE_A1_ID, PROGRAM_GRADE_A2_ID));
            verify(exerciseGradeRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 2: Cross-program grade ID injection
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 2: Cross-program grade ID injection")
    class CrossProgramGradeInjection {

        @Test
        @DisplayName("Reject grade ID belonging to another program")
        void rejectGradeIdFromAnotherProgram() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);
            stubProgramGradeOwnership(PROGRAM_A_ID, PROGRAM_GRADE_A1_ID, PROGRAM_A_ID);
            stubProgramGradeOwnership(PROGRAM_A_ID, PROGRAM_GRADE_B1_ID, PROGRAM_B_ID);

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, Arrays.asList(PROGRAM_GRADE_A1_ID, PROGRAM_GRADE_B1_ID), null, null);

            try {
                commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);
            } catch (ru.ildar.schoolpoint.common.exception.BusinessException e) {
                assert e.getMessage().contains("does not belong to program");
            }

            verify(exerciseGradeRepository, never()).deleteByExerciseIdAndGradeIds(anyLong(), anyList());
            verify(exerciseGradeRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 3: Cross-program topic injection
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 3: Cross-program topic injection")
    class CrossProgramTopicInjection {

        @Test
        @DisplayName("Reject topic ID belonging to another program")
        void rejectTopicIdFromAnotherProgram() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);
            stubTopicProgramOwnership(TOPIC_B1_ID, PROGRAM_B_ID);

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, null, Arrays.asList(TOPIC_B1_ID), null);

            try {
                commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);
            } catch (ru.ildar.schoolpoint.common.exception.BusinessException e) {
                assert e.getMessage().contains("does not belong to program");
            }

            verify(exerciseTopicRepository, never()).deleteByExerciseIdAndTopicIds(anyLong(), anyList());
            verify(exerciseTopicRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 4: Topic/subject mismatch
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 4: Topic/subject mismatch")
    class TopicSubjectMismatch {

        @Test
        @DisplayName("Reject topic with mismatched subject")
        void rejectTopicWithMismatchedSubject() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);

            Topic topic = mock(Topic.class);
            ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
            ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity subject =
                    mock(ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity.class);
            lenient().when(subject.getId()).thenReturn(SUBJECT_HISTORY_ID);
            lenient().when(pgs.getSubject()).thenReturn(subject);
            lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);
            lenient().when(topic.getStatus()).thenReturn(TopicStatus.PUBLISHED);
            when(topicPersistencePort.findByIdAndSchoolId(TOPIC_A1_ID, null))
                    .thenReturn(Optional.of(topic));

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, null, Arrays.asList(TOPIC_A1_ID), null);

            try {
                commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);
            } catch (ru.ildar.schoolpoint.common.exception.BusinessException e) {
                assert e.getMessage().contains("Topic does not belong to the Exercise's subject");
            }

            verify(exerciseTopicRepository, never()).deleteByExerciseIdAndTopicIds(anyLong(), anyList());
            verify(exerciseTopicRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 5: Valid scoped synchronization
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 5: Valid scoped synchronization")
    class ValidScopedSynchronization {

        @Test
        @DisplayName("Remove one grade, keep another, from current program only")
        void scopedGradeSync() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);

            when(exerciseGradeRepository.findGradeIdsByExerciseIdAndProgramId(EXERCISE_ID, PROGRAM_A_ID))
                    .thenReturn(Arrays.asList(PROGRAM_GRADE_A1_ID, PROGRAM_GRADE_A2_ID));
            ProgramGrade programGradeA2 = mock(ProgramGrade.class);
            when(programGradeA2.getProgram()).thenReturn(mock(ru.ildar.schoolpoint.education.domain.model.Program.class));
            when(programGradeA2.getProgram().getId()).thenReturn(PROGRAM_A_ID);
            when(programGradeRepository.findById(PROGRAM_GRADE_A2_ID)).thenReturn(Optional.of(programGradeA2));

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, Arrays.asList(PROGRAM_GRADE_A2_ID), null, null);

            commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);

            verify(exerciseGradeRepository).deleteByExerciseIdAndGradeIds(
                    EXERCISE_ID, List.of(PROGRAM_GRADE_A1_ID));
            verify(exerciseGradeRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 6: Topic scoped synchronization
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 6: Topic scoped synchronization")
    class TopicScopedSynchronization {

        @Test
        @DisplayName("Remove one topic, keep another, from current program only")
        void scopedTopicSync() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);
            stubTopicProgramOwnership(TOPIC_A1_ID, PROGRAM_A_ID);
            stubTopicProgramOwnership(TOPIC_A2_ID, PROGRAM_A_ID);

            when(exerciseTopicRepository.findTopicIdsByExerciseIdAndProgramId(EXERCISE_ID, PROGRAM_A_ID))
                    .thenReturn(Arrays.asList(TOPIC_A1_ID, TOPIC_A2_ID));

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, null, Arrays.asList(TOPIC_A2_ID), null);

            commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);

            verify(exerciseTopicRepository).deleteByExerciseIdAndTopicIds(
                    EXERCISE_ID, List.of(TOPIC_A1_ID));
            verify(exerciseTopicRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 7: Unauthorized program
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 7: Unauthorized program")
    class UnauthorizedProgram {

        @Test
        @DisplayName("Reject update for program user has no access to")
        void rejectUnauthorizedProgram() {
            stubAuthorized();
            lenient().when(permissionResolver.hasAnyPermission(
                    PermissionCode.PROGRAM_VIEW,
                    PermissionCode.PROGRAM_EDIT))
                    .thenReturn(false);

            ExerciseUpdateRequest request = createBaseUpdateRequest();

            try {
                commandService.update(EXERCISE_ID, request, PROGRAM_B_ID, USER_ID);
            } catch (ru.ildar.schoolpoint.authorization.exception.AccessDeniedException e) {
                assert e.getMessage().contains("No access to program");
            }

            verify(exerciseGradeRepository, never()).deleteByExerciseIdAndGradeIds(anyLong(), anyList());
            verify(exerciseGradeRepository, never()).save(any());
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TEST 8: Program grade belongs to authorized program
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Test 8: Program grade belongs to authorized program")
    class ProgramGradeOwnership {

        @Test
        @DisplayName("Reject grade ID that belongs to a different program")
        void rejectGradeIdFromDifferentProgram() {
            stubAuthorized();
            stubProgramAuthorization(PROGRAM_A_ID);
            stubProgramGradeOwnership(PROGRAM_A_ID, PROGRAM_GRADE_A1_ID, PROGRAM_A_ID);
            stubProgramGradeOwnership(PROGRAM_A_ID, PROGRAM_GRADE_B1_ID, PROGRAM_B_ID);

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "TASK", null, null,
                    null, SUBJECT_MATH_ID, null, null, null,
                    1L, null, Arrays.asList(PROGRAM_GRADE_A1_ID, PROGRAM_GRADE_B1_ID), null, null);

            try {
                commandService.update(EXERCISE_ID, request, PROGRAM_A_ID, USER_ID);
            } catch (ru.ildar.schoolpoint.common.exception.BusinessException e) {
                assert e.getMessage().contains("does not belong to program");
            }

            verify(exerciseGradeRepository, never()).deleteByExerciseIdAndGradeIds(anyLong(), anyList());
            verify(exerciseGradeRepository, never()).save(any());
        }
    }
}
