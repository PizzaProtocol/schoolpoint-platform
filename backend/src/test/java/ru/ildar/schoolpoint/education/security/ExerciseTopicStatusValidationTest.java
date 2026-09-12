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
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.Collections;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Topic Status Validation")
class ExerciseTopicStatusValidationTest {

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

    private static final Long SCHOOL_ID = 100L;
    private static final Long USER_ID = 10L;
    private static final Long EXERCISE_ID = 1001L;
    private static final Long SUBJECT_ID = 3001L;
    private static final Long PROGRAM_ID = 10L;
    private static final Long TOPIC_PUBLISHED_ID = 2001L;
    private static final Long TOPIC_DRAFT_ID = 2002L;
    private static final Long TOPIC_ARCHIVED_ID = 2003L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(
                exercisePersistencePort, topicPersistencePort,
                subjectRepository, exerciseMapper, schoolContext, permissionResolver,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                programGradeSubjectRepository, programGradeRepository, tagRepository);
    }

    private void stubSchoolContext() {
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
    }

    private void stubExerciseForUpdate() {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);
        lenient().when(exercise.getSubjectId()).thenReturn(SUBJECT_ID);
        lenient().when(exercise.getVersion()).thenReturn(1L);
        lenient().when(exercise.isDeleted()).thenReturn(false);
        when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(exercise));
        lenient().when(exercisePersistencePort.save(any())).thenReturn(exercise);
        lenient().when(exerciseMapper.toResponse(any())).thenReturn(mock(ExerciseResponse.class));
    }

    private void stubSubject() {
        lenient().when(subjectRepository.findById(SUBJECT_ID))
                .thenReturn(Optional.of(mock(ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity.class)));
    }

    private Topic createTopic(Long id, TopicStatus status) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(id);
        lenient().when(topic.getStatus()).thenReturn(status);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(mock(ProgramGradeSubject.class));
        return topic;
    }

    private void stubTopicLookup(Topic topic) {
        lenient().when(topicPersistencePort.findSystemTopicById(topic.getId()))
                .thenReturn(Optional.of(topic));
        lenient().when(topicPersistencePort.findByIdAndSchoolId(topic.getId(), null))
                .thenReturn(Optional.empty());
        lenient().when(topicPersistencePort.findByIdAndSchoolId(topic.getId(), SCHOOL_ID))
                .thenReturn(Optional.of(topic));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Exercise Create: Topic status validation
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Exercise Create")
    class ExerciseCreate {

        @Test
        @DisplayName("PUBLISHED topic can be attached to exercise")
        void publishedTopicAllowed() {
            stubSchoolContext();
            stubSubject();

            Topic publishedTopic = createTopic(TOPIC_PUBLISHED_ID, TopicStatus.PUBLISHED);
            stubTopicLookup(publishedTopic);
            when(exercisePersistencePort.save(any())).thenReturn(mock(Exercise.class));
            when(exerciseMapper.toResponse(any())).thenReturn(mock(ExerciseResponse.class));

            ExerciseCreateRequest request = new ExerciseCreateRequest(
                    "Test Exercise", "Desc", "QUIZ", 10, 30,
                    null, SUBJECT_ID, null, null, null,
                    null, Collections.singletonList(TOPIC_PUBLISHED_ID), null);

            commandService.create(request, USER_ID);
        }

        @Test
        @DisplayName("DRAFT topic is rejected during exercise creation")
        void draftTopicRejected() {
            stubSchoolContext();
            stubSubject();

            Topic draftTopic = createTopic(TOPIC_DRAFT_ID, TopicStatus.DRAFT);
            stubTopicLookup(draftTopic);

            ExerciseCreateRequest request = new ExerciseCreateRequest(
                    "Test Exercise", "Desc", "QUIZ", 10, 30,
                    null, SUBJECT_ID, null, null, null,
                    null, Collections.singletonList(TOPIC_DRAFT_ID), null);

            assertThatThrownBy(() -> commandService.create(request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("not published")
                    .hasMessageContaining("DRAFT");
        }

        @Test
        @DisplayName("ARCHIVED topic is rejected during exercise creation")
        void archivedTopicRejected() {
            stubSchoolContext();
            stubSubject();

            Topic archivedTopic = createTopic(TOPIC_ARCHIVED_ID, TopicStatus.ARCHIVED);
            stubTopicLookup(archivedTopic);

            ExerciseCreateRequest request = new ExerciseCreateRequest(
                    "Test Exercise", "Desc", "QUIZ", 10, 30,
                    null, SUBJECT_ID, null, null, null,
                    null, Collections.singletonList(TOPIC_ARCHIVED_ID), null);

            assertThatThrownBy(() -> commandService.create(request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("not published")
                    .hasMessageContaining("ARCHIVED");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Exercise Update: Topic status validation (context-aware path)
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Exercise Update (context-aware)")
    class ExerciseUpdateContextAware {

        @Test
        @DisplayName("PUBLISHED topic can be attached during update")
        void publishedTopicAllowed() {
            stubSchoolContext();
            stubExerciseForUpdate();
            stubSubject();

            Topic publishedTopic = createTopic(TOPIC_PUBLISHED_ID, TopicStatus.PUBLISHED);
            stubTopicLookup(publishedTopic);

            lenient().when(permissionResolver.hasAnyPermission(
                    PermissionCode.PROGRAM_VIEW, PermissionCode.PROGRAM_EDIT))
                    .thenReturn(true);

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "QUIZ", 10, 30, null,
                    SUBJECT_ID, null, null, null, 1L,
                    null, null, Collections.singletonList(TOPIC_PUBLISHED_ID), null);

            commandService.update(EXERCISE_ID, request, PROGRAM_ID, USER_ID);
        }

        @Test
        @DisplayName("DRAFT topic is rejected during context-aware update")
        void draftTopicRejected() {
            stubSchoolContext();
            stubExerciseForUpdate();
            stubSubject();

            Topic draftTopic = createTopic(TOPIC_DRAFT_ID, TopicStatus.DRAFT);
            stubTopicLookup(draftTopic);

            lenient().when(permissionResolver.hasAnyPermission(
                    PermissionCode.PROGRAM_VIEW, PermissionCode.PROGRAM_EDIT))
                    .thenReturn(true);

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "QUIZ", 10, 30, null,
                    SUBJECT_ID, null, null, null, 1L,
                    null, null, Collections.singletonList(TOPIC_DRAFT_ID), null);

            assertThatThrownBy(() -> commandService.update(EXERCISE_ID, request, PROGRAM_ID, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("not published")
                    .hasMessageContaining("DRAFT");
        }

        @Test
        @DisplayName("ARCHIVED topic is rejected during context-aware update")
        void archivedTopicRejected() {
            stubSchoolContext();
            stubExerciseForUpdate();
            stubSubject();

            Topic archivedTopic = createTopic(TOPIC_ARCHIVED_ID, TopicStatus.ARCHIVED);
            stubTopicLookup(archivedTopic);

            lenient().when(permissionResolver.hasAnyPermission(
                    PermissionCode.PROGRAM_VIEW, PermissionCode.PROGRAM_EDIT))
                    .thenReturn(true);

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "QUIZ", 10, 30, null,
                    SUBJECT_ID, null, null, null, 1L,
                    null, null, Collections.singletonList(TOPIC_ARCHIVED_ID), null);

            assertThatThrownBy(() -> commandService.update(EXERCISE_ID, request, PROGRAM_ID, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("not published")
                    .hasMessageContaining("ARCHIVED");
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Exercise Update: Existing relation preservation
    // ═══════════════════════════════════════════════════════════════════════

    @Nested
    @DisplayName("Existing relation preservation")
    class ExistingRelationPreservation {

        @Test
        @DisplayName("Existing ExerciseTopic relations are not deleted just because topic is not in new list")
        void existingRelationsPreserved() {
            stubSchoolContext();
            stubExerciseForUpdate();
            stubSubject();

            lenient().when(permissionResolver.hasAnyPermission(
                    PermissionCode.PROGRAM_VIEW, PermissionCode.PROGRAM_EDIT))
                    .thenReturn(true);

            when(exerciseTopicRepository.findTopicIdsByExerciseIdAndProgramId(EXERCISE_ID, PROGRAM_ID))
                    .thenReturn(Collections.emptyList());

            ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                    "Test Exercise", null, "QUIZ", 10, 30, null,
                    SUBJECT_ID, null, null, null, 1L,
                    null, null, Collections.emptyList(), null);

            commandService.update(EXERCISE_ID, request, PROGRAM_ID, USER_ID);
        }
    }
}
