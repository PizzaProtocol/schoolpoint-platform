package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.application.service.ProgramDraftFactory;
import ru.ildar.schoolpoint.education.application.service.ProgramValidationService;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.application.service.TopicQueryService;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgramServiceSubjectsAggregateTest {

    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationSystemRepository educationSystemRepository;
    @Mock
    private GradeLevelRepository gradeLevelRepository;
    @Mock
    private GradeLevelMapper gradeLevelMapper;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ProgramMapper programMapper;
    @Mock
    private ProgramStructureService programStructureService;
    @Mock
    private ProgramDraftFactory programDraftFactory;
    @Mock
    private Audit audit;
    @Mock
    private ProgramValidationService programValidationService;
    @Mock
    private TopicQueryService topicQueryService;

    private ProgramService service;

    private static final Long USER_ID = 1L;
    private static final Long PROGRAM_ID = 100L;
    private static final Long GRADE_ID = 200L;
    private static final Long GRADE_LEVEL_ID = 300L;
    private static final Long SUBJECT_ID = 400L;

    private Program activeProgram;
    private ProgramGrade grade;
    private GradeLevelEntity gradeLevel;
    private SubjectEntity subjectEntity;

    @BeforeEach
    void setUp() {
        ProgramTargetUserResolver targetUserResolver = new ProgramTargetUserResolver(userRepository);
        AggregateCalculationService aggregateCalculationService = new AggregateCalculationService(
                topicRepository, lessonRepository, TopicTargetResolver.DEFAULT_TARGET_LESSONS);
        ProgramGradeSubjectAggregateService aggregateService =
                new ProgramGradeSubjectAggregateService(aggregateCalculationService, targetUserResolver);

        service = new ProgramService(
                programRepository, programGradeRepository, programGradeSubjectRepository,
                topicRepository, lessonRepository,
                educationSystemRepository, gradeLevelRepository, gradeLevelMapper,
                subjectRepository, targetUserResolver, programMapper, programStructureService,
                programDraftFactory, audit, programValidationService, topicQueryService,
                aggregateService, aggregateCalculationService
        );

        activeProgram = mock(Program.class);
        lenient().when(activeProgram.getId()).thenReturn(PROGRAM_ID);
        lenient().when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(Optional.of(activeProgram));

        gradeLevel = mock(GradeLevelEntity.class);
        lenient().when(gradeLevel.getId()).thenReturn(GRADE_LEVEL_ID);
        lenient().when(gradeLevel.getName()).thenReturn("5");
        lenient().when(gradeLevel.getSortOrder()).thenReturn(1);

        grade = mock(ProgramGrade.class);
        lenient().when(grade.getId()).thenReturn(GRADE_ID);
        lenient().when(grade.getProgram()).thenReturn(activeProgram);
        lenient().when(grade.getGradeLevel()).thenReturn(gradeLevel);

        subjectEntity = mock(SubjectEntity.class);
        lenient().when(subjectEntity.getId()).thenReturn(SUBJECT_ID);
        lenient().when(subjectEntity.getName()).thenReturn("Math");
    }

    private ProgramGradeSubject mockSubject(Long subjectId) {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(subjectId);
        lenient().when(pgs.getProgramGrade()).thenReturn(grade);
        lenient().when(pgs.getSubject()).thenReturn(subjectEntity);
        lenient().when(pgs.getSortOrder()).thenReturn(1);
        lenient().when(pgs.getIsActive()).thenReturn(true);
        return pgs;
    }

    private Topic mockTopic(Long topicId, Integer targetLessonsCount, Long subjectId) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(topicId);
        lenient().when(topic.getTargetLessonsCount()).thenReturn(targetLessonsCount);
        ProgramGradeSubject pgs = mockSubject(subjectId);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);
        return topic;
    }

    // ========= Acceptance Criterion 1: 2 topics with default 5 =========

    @Nested
    class TwoTopicsDefault {

        @Test
        void actualEqualsNumberOfTopicsAndPlannedEqualsDefaultTimesTopics() {
            ProgramGradeSubject subject1 = mockSubject(1L);
            Topic topic1 = mockTopic(101L, null, 1L);
            Topic topic2 = mockTopic(102L, null, 1L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L)))
                    .thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of(
                            new Object[]{101L, 1L},
                            new Object[]{102L, 1L}
                    ));

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(1);
            assertThat(responses.get(0).getLessonsActualTotal()).isEqualTo(2);
            assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(10);
        }
    }

    // ========= Acceptance Criterion 2: Topic with override =========

    @Nested
    class TopicWithOverride {

        @Test
        void plannedTotalIncludesOverrideAndDefault() {
            ProgramGradeSubject subject1 = mockSubject(1L);
            Topic topicWithOverride = mockTopic(101L, 10, 1L);
            Topic topicDefault = mockTopic(102L, null, 1L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L)))
                    .thenReturn(List.of(topicWithOverride, topicDefault));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of());

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(1);
            assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(15); // 10 + 5
        }
    }

    // ========= Acceptance Criterion 3: Empty subject =========

    @Nested
    class EmptySubject {

        @Test
        void noTopicsReturnsZeros() {
            ProgramGradeSubject subject1 = mockSubject(1L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L)))
                    .thenReturn(List.of());

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(1);
            assertThat(responses.get(0).getLessonsActualTotal()).isZero();
            assertThat(responses.get(0).getLessonsPlannedTotal()).isZero();
        }
    }

    // ========= Acceptance Criterion 4: Deleted topics excluded =========

    @Nested
    class DeletedTopicsExcluded {

        @Test
        void deletedTopicsAreNotLoaded() {
            ProgramGradeSubject subject1 = mockSubject(1L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L)))
                    .thenReturn(List.of());

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(1);
            assertThat(responses.get(0).getLessonsActualTotal()).isZero();
            assertThat(responses.get(0).getLessonsPlannedTotal()).isZero();
        }
    }

    // ========= Fallback user: userRepository.findById(userId) -> empty =========

    @Nested
    class FallbackUser {

        @Test
        void missingUser_throwsNotFoundException() {
            when(userRepository.findById(USER_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.getSubjects(PROGRAM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("User not found: " + USER_ID);

            verify(userRepository).findById(USER_ID);
        }
    }

    // ========= Acceptance Criterion 5: Repository called exactly once =========

    @Nested
    class BatchLoading {

        @Test
        void topicRepositoryCalledOnceForMultipleSubjectsAndAggregatesEachSubject() {
            ProgramGradeSubject subject1 = mockSubject(1L);
            ProgramGradeSubject subject2 = mockSubject(2L);
            // Subject 1: default target (5), 3 actual lessons
            Topic topic1 = mockTopic(101L, null, 1L);
            // Subject 2: override target (10), 2 actual lessons
            Topic topic2 = mockTopic(102L, 10, 2L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1, subject2));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L, 2L)))
                    .thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of(
                            new Object[]{101L, 3L},
                            new Object[]{102L, 2L}
                    ));

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(2);
            assertThat(responses.get(0).getId()).isEqualTo(1L);
            assertThat(responses.get(0).getLessonsActualTotal()).isEqualTo(3);
            assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(5);
            assertThat(responses.get(1).getId()).isEqualTo(2L);
            assertThat(responses.get(1).getLessonsActualTotal()).isEqualTo(2);
            assertThat(responses.get(1).getLessonsPlannedTotal()).isEqualTo(10);

            verify(topicRepository, times(1))
                    .findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L, 2L));
            @SuppressWarnings("unchecked")
            ArgumentCaptor<List<Long>> topicIdsCaptor = ArgumentCaptor.forClass(List.class);
            verify(lessonRepository, times(1))
                    .countByTopicIdsGrouped(topicIdsCaptor.capture());
            assertThat(topicIdsCaptor.getValue()).containsExactlyInAnyOrder(101L, 102L);
        }

        @Test
        void aggregatesMultipleTopicsWithinSubjectWithoutMixingSubjects() {
            ProgramGradeSubject subject1 = mockSubject(1L);
            ProgramGradeSubject subject2 = mockSubject(2L);
            // Subject 1 has two topics: default (5) + override (4) = planned 9;
            // lesson counts only for topic 101 (3), topic 103 has no lessons (missing row -> 0).
            Topic topic101 = mockTopic(101L, null, 1L);
            Topic topic103 = mockTopic(103L, 4, 1L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1, subject2));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L, 2L)))
                    .thenReturn(List.of(topic101, topic103));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 103L)))
                    .thenReturn(List.<Object[]>of(new Object[]{101L, 3L}));

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(5);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(2);
            assertThat(responses.get(0).getId()).isEqualTo(1L);
            assertThat(responses.get(0).getLessonsActualTotal()).isEqualTo(3);
            assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(9); // 5 + 4
            // Subject 2 has no topics and must not receive subject 1's counts.
            assertThat(responses.get(1).getId()).isEqualTo(2L);
            assertThat(responses.get(1).getLessonsActualTotal()).isZero();
            assertThat(responses.get(1).getLessonsPlannedTotal()).isZero();

            verify(topicRepository, times(1))
                    .findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L, 2L));
            @SuppressWarnings("unchecked")
            ArgumentCaptor<List<Long>> topicIdsCaptor = ArgumentCaptor.forClass(List.class);
            verify(lessonRepository, times(1))
                    .countByTopicIdsGrouped(topicIdsCaptor.capture());
            assertThat(topicIdsCaptor.getValue()).containsExactlyInAnyOrder(101L, 103L);
        }

        @Test
        void emptySubjectListReturnsEmptyWithoutBatchLoading() {
            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of());

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).isEmpty();
            verify(programGradeSubjectRepository, times(1)).findByProgramIdOrdered(PROGRAM_ID);
            verifyNoInteractions(topicRepository, lessonRepository);
        }
    }

    // ========= ARCHIVED уроки не учитываются в lessonsActualTotal =========

    @Nested
    class ArchivedLessonsExcluded {

        @Test
        void archivedOnlyTopicOmittedFromRepositoryCountsDoesNotAddToActualTotal() {
            ProgramGradeSubject subject1 = mockSubject(1L);
            Topic topicWithActiveLessons = mockTopic(101L, null, 1L);
            Topic archivedOnlyTopic = mockTopic(102L, null, 1L);

            when(programGradeSubjectRepository.findByProgramIdOrdered(PROGRAM_ID))
                    .thenReturn(List.of(subject1));
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L)))
                    .thenReturn(List.of(topicWithActiveLessons, archivedOnlyTopic));
            // countByTopicIdsGrouped considers only DRAFT + PUBLISHED;
            // the topic with only ARCHIVED lessons is absent from the result.
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.<Object[]>of(new Object[]{101L, 2L}));

            UserEntity user = new UserEntity();
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            List<ProgramGradeSubjectResponse> responses = service.getSubjects(PROGRAM_ID, USER_ID);

            assertThat(responses).hasSize(1);
            assertThat(responses.get(0).getLessonsActualTotal()).isEqualTo(2);
            assertThat(responses.get(0).getLessonsPlannedTotal()).isEqualTo(10);
        }
    }
}
