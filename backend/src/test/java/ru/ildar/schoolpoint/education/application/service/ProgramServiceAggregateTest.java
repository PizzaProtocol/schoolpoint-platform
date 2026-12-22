package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.application.service.ProgramDraftFactory;
import ru.ildar.schoolpoint.education.application.service.ProgramValidationService;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.math.BigInteger;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgramServiceAggregateTest {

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

    private ProgramService service;

    private static final Long PROGRAM_ID = 100L;
    private static final Long USER_ID = 1L;

    private Program program;

    @BeforeEach
    void setUp() {
        service = new ProgramService(
                programRepository, programGradeRepository, programGradeSubjectRepository,
                topicRepository, lessonRepository,
                educationSystemRepository, gradeLevelRepository, gradeLevelMapper,
                subjectRepository, new ProgramTargetUserResolver(userRepository),
                programMapper, programStructureService, programDraftFactory,
                audit, programValidationService, mock(TopicQueryService.class),
                mock(ProgramGradeSubjectAggregateService.class)
        );

        program = mock(Program.class);
        lenient().when(program.getId()).thenReturn(PROGRAM_ID);
        lenient().when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(java.util.Optional.of(program));

        lenient().when(programGradeRepository.countByProgramIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(0);
        lenient().when(programGradeSubjectRepository.countByProgramId(PROGRAM_ID))
                .thenReturn(0);
        lenient().when(programMapper.toResponse(org.mockito.ArgumentMatchers.any()))
                .thenReturn(new ProgramResponse());
    }

    // ========= lessonsPlannedTotal без override (только default) =========

    @Nested
    class PlannedTotalWithoutOverride {

        @Test
        void sumsDefaultForAllTopics() {
            Topic topic1 = mockTopic(1L, null);
            Topic topic2 = mockTopic(2L, null);
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L, 2L))).thenReturn(List.of());

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsPlannedTotal()).isEqualTo(6); // 3 + 3
            assertThat(response.getLessonsActualTotal()).isEqualTo(0);
        }
    }

    // ========= lessonsPlannedTotal с override =========

    @Nested
    class PlannedTotalWithOverride {

        @Test
        void usesOverrideWherePresentAndDefaultOtherwise() {
            Topic topicWithOverride = mockTopic(1L, 7);
            Topic topicWithoutOverride = mockTopic(2L, null);
            when(topicRepository.findByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(topicWithOverride, topicWithoutOverride));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L, 2L))).thenReturn(List.of());

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsPlannedTotal()).isEqualTo(10); // 7 + 3
        }
    }

    // ========= lessonsActualTotal =========

    @Nested
    class ActualTotal {

        @Test
        void sumsLessonCountsAcrossTopics() {
            Topic topic1 = mockTopic(1L, null);
            Topic topic2 = mockTopic(2L, null);
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L, 2L)))
                    .thenReturn(List.of(
                            new Object[]{1L, 4L},
                            new Object[]{2L, 6L}
                    ));

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsActualTotal()).isEqualTo(10); // 4 + 6
        }

        @Test
        void handlesNonLongTypesInObjectArray() {
            Topic topic1 = mockTopic(1L, null);
            Topic topic2 = mockTopic(2L, null);
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L, 2L)))
                    .thenReturn(List.of(
                            new Object[]{1L, 4},          // Integer
                            new Object[]{2L, BigInteger.valueOf(6)} // BigInteger
                    ));

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsActualTotal()).isEqualTo(10); // 4 + 6
        }
    }

    // ========= resolveUser fallback =========

    @Nested
    class ResolveUserFallback {

        @Test
        void userNotFound_logsWarnAndFallsBack() {
            Topic topic = mockTopic(1L, null);
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(topic));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L))).thenReturn(List.of());
            when(userRepository.findById(USER_ID)).thenReturn(Optional.empty());

            Logger logger = (Logger) LoggerFactory.getLogger(ProgramTargetUserResolver.class);
            ListAppender<ILoggingEvent> appender = new ListAppender<>();
            appender.start();
            logger.addAppender(appender);
            try {
                ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

                assertThat(appender.list)
                        .extracting(ILoggingEvent::getFormattedMessage)
                        .anySatisfy(msg -> assertThat(msg).contains("User 1 not found"));
                assertThat(response.getLessonsPlannedTotal())
                        .isEqualTo(ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver.DEFAULT_TARGET_LESSONS);
                assertThat(response.getLessonsActualTotal()).isZero();
            } finally {
                logger.detachAppender(appender);
            }
        }
    }

    // ========= Edge cases =========

    @Nested
    class EdgeCases {

        @Test
        void emptyProgramReturnsZeros() {
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of());

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsPlannedTotal()).isZero();
            assertThat(response.getLessonsActualTotal()).isZero();
        }

        @Test
        void topicWithOverrideZero() {
            Topic topic = mockTopic(1L, 0);
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(topic));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L))).thenReturn(List.of());

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsPlannedTotal()).isEqualTo(0);
        }

        @Test
        void topicWithoutOverrideFallsBackToDefault() {
            Topic topic = mockTopic(1L, null);
            when(topicRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(topic));
            when(lessonRepository.countByTopicIdsGrouped(List.of(1L))).thenReturn(List.of());

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(4);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            ProgramResponse response = service.findById(PROGRAM_ID, USER_ID);

            assertThat(response.getLessonsPlannedTotal()).isEqualTo(4);
        }
    }

    // ========= Batch loading in search =========

    @Nested
    class BatchLoading {

        @Test
        void searchLoadsTopicsAndLessonCountsOncePerPage() {
            Program program1 = mock(Program.class);
            Program program2 = mock(Program.class);
            lenient().when(program1.getId()).thenReturn(100L);
            lenient().when(program2.getId()).thenReturn(200L);

            List<Program> content = List.of(program1, program2);
            Page<Program> page = new PageImpl<>(content);
            lenient().when(programRepository.findByIsDeletedFalse(org.mockito.ArgumentMatchers.any(Pageable.class)))
                    .thenReturn(page);

            // Build topic -> program chain for program1 (topics 1,2)
            Topic topic1 = mockTopic(1L, null);
            Topic topic2 = mockTopic(2L, null);
            ProgramGradeSubject pgs1 = mock(ProgramGradeSubject.class);
            ProgramGrade pg1 = mock(ProgramGrade.class);
            lenient().when(pg1.getProgram()).thenReturn(program1);
            lenient().when(pgs1.getProgramGrade()).thenReturn(pg1);
            lenient().when(topic1.getProgramGradeSubject()).thenReturn(pgs1);
            lenient().when(topic2.getProgramGradeSubject()).thenReturn(pgs1);

            // Build topic -> program chain for program2 (topics 3,4)
            Topic topic3 = mockTopic(3L, null);
            Topic topic4 = mockTopic(4L, null);
            ProgramGradeSubject pgs2 = mock(ProgramGradeSubject.class);
            ProgramGrade pg2 = mock(ProgramGrade.class);
            lenient().when(pg2.getProgram()).thenReturn(program2);
            lenient().when(pgs2.getProgramGrade()).thenReturn(pg2);
            lenient().when(topic3.getProgramGradeSubject()).thenReturn(pgs2);
            lenient().when(topic4.getProgramGradeSubject()).thenReturn(pgs2);

            when(topicRepository.findByProgramIdIn(List.of(100L, 200L)))
                    .thenReturn(List.of(topic1, topic2, topic3, topic4));

            when(lessonRepository.countByTopicIdsGrouped(List.of(1L, 2L, 3L, 4L)))
                    .thenReturn(List.of(
                            new Object[]{1L, 2L},
                            new Object[]{2L, 3L},
                            new Object[]{3L, 1L},
                            new Object[]{4L, 0L}
                    ));

            // Batch grade/subject counts
            when(programGradeRepository.countByProgramIdInAndIsDeletedFalse(List.of(100L, 200L)))
                    .thenReturn(List.of(
                            new Object[]{100L, 3},
                            new Object[]{200L, 5}
                    ));
            when(programGradeSubjectRepository.countByProgramIdIn(List.of(100L, 200L)))
                    .thenReturn(List.of(
                            new Object[]{100L, 2},
                            new Object[]{200L, 4}
                    ));

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
            lenient().when(programMapper.toResponse(program1)).thenReturn(new ProgramResponse());
            lenient().when(programMapper.toResponse(program2)).thenReturn(new ProgramResponse());

            Page<ProgramResponse> response = service.search(null, PageRequest.of(0, 20), USER_ID);

            assertThat(response.getContent()).hasSize(2);
            verify(topicRepository, times(1)).findByProgramIdIn(anyList());
            verify(lessonRepository, times(1)).countByTopicIdsGrouped(anyList());
            verify(programGradeRepository, times(1)).countByProgramIdInAndIsDeletedFalse(anyList());
            verify(programGradeSubjectRepository, times(1)).countByProgramIdIn(anyList());

            // Program 1: topics 1,2 -> actual=2+3=5, planned=3+3=6; grades=3, subjects=2
            ProgramResponse r1 = response.getContent().get(0);
            assertThat(r1.getLessonsActualTotal()).isEqualTo(5);
            assertThat(r1.getLessonsPlannedTotal()).isEqualTo(6);
            assertThat(r1.getGradeCount()).isEqualTo(3);
            assertThat(r1.getSubjectCount()).isEqualTo(2);

            // Program 2: topics 3,4 -> actual=1+0=1, planned=3+3=6; grades=5, subjects=4
            ProgramResponse r2 = response.getContent().get(1);
            assertThat(r2.getLessonsActualTotal()).isEqualTo(1);
            assertThat(r2.getLessonsPlannedTotal()).isEqualTo(6);
            assertThat(r2.getGradeCount()).isEqualTo(5);
            assertThat(r2.getSubjectCount()).isEqualTo(4);
        }

        @Test
        void search_batchesGradeAndSubjectCounts() {
            Program program1 = mock(Program.class);
            Program program2 = mock(Program.class);
            Program program3 = mock(Program.class);
            lenient().when(program1.getId()).thenReturn(10L);
            lenient().when(program2.getId()).thenReturn(20L);
            lenient().when(program3.getId()).thenReturn(30L);

            List<Program> content = List.of(program1, program2, program3);
            Page<Program> page = new PageImpl<>(content);
            lenient().when(programRepository.findByIsDeletedFalse(org.mockito.ArgumentMatchers.any(Pageable.class)))
                    .thenReturn(page);

            when(topicRepository.findByProgramIdIn(List.of(10L, 20L, 30L))).thenReturn(List.of());
            when(programGradeRepository.countByProgramIdInAndIsDeletedFalse(List.of(10L, 20L, 30L)))
                    .thenReturn(List.of(
                            new Object[]{10L, 1},
                            new Object[]{20L, 2},
                            new Object[]{30L, 3}
                    ));
            when(programGradeSubjectRepository.countByProgramIdIn(List.of(10L, 20L, 30L)))
                    .thenReturn(List.of(
                            new Object[]{10L, 4},
                            new Object[]{20L, 5},
                            new Object[]{30L, 6}
                    ));

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
            lenient().when(programMapper.toResponse(program1)).thenReturn(new ProgramResponse());
            lenient().when(programMapper.toResponse(program2)).thenReturn(new ProgramResponse());
            lenient().when(programMapper.toResponse(program3)).thenReturn(new ProgramResponse());

            Page<ProgramResponse> response = service.search(null, PageRequest.of(0, 20), USER_ID);

            assertThat(response.getContent()).hasSize(3);
            verify(programGradeRepository, times(1)).countByProgramIdInAndIsDeletedFalse(anyList());
            verify(programGradeSubjectRepository, times(1)).countByProgramIdIn(anyList());

            assertThat(response.getContent().get(0).getGradeCount()).isEqualTo(1);
            assertThat(response.getContent().get(0).getSubjectCount()).isEqualTo(4);
            assertThat(response.getContent().get(1).getGradeCount()).isEqualTo(2);
            assertThat(response.getContent().get(1).getSubjectCount()).isEqualTo(5);
            assertThat(response.getContent().get(2).getGradeCount()).isEqualTo(3);
            assertThat(response.getContent().get(2).getSubjectCount()).isEqualTo(6);
        }

        @Test
        void emptyPage_doesNotCallRepositories() {
            Page<Program> emptyPage = new PageImpl<>(List.of());
            lenient().when(programRepository.findByIsDeletedFalse(org.mockito.ArgumentMatchers.any(Pageable.class)))
                    .thenReturn(emptyPage);
            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

            Page<ProgramResponse> response = service.search(null, PageRequest.of(0, 20), USER_ID);

            assertThat(response.getContent()).isEmpty();
            verifyNoInteractions(topicRepository, lessonRepository,
                    programGradeRepository, programGradeSubjectRepository);
        }

        @Test
        void programWithoutTopics_returnsZeros() {
            Program program1 = mock(Program.class);
            lenient().when(program1.getId()).thenReturn(100L);
            Page<Program> page = new PageImpl<>(List.of(program1));
            lenient().when(programRepository.findByIsDeletedFalse(org.mockito.ArgumentMatchers.any(Pageable.class)))
                    .thenReturn(page);

            when(topicRepository.findByProgramIdIn(List.of(100L))).thenReturn(List.of());
            when(programGradeRepository.countByProgramIdInAndIsDeletedFalse(List.of(100L)))
                    .thenReturn(java.util.Collections.singletonList(new Object[]{100L, 2}));
            when(programGradeSubjectRepository.countByProgramIdIn(List.of(100L)))
                    .thenReturn(java.util.Collections.singletonList(new Object[]{100L, 3}));

            UserEntity user = new UserEntity();
            user.setDefaultLessonsPerTopic(3);
            when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
            lenient().when(programMapper.toResponse(program1)).thenReturn(new ProgramResponse());

            Page<ProgramResponse> response = service.search(null, PageRequest.of(0, 20), USER_ID);

            assertThat(response.getContent()).hasSize(1);
            ProgramResponse r = response.getContent().get(0);
            assertThat(r.getLessonsActualTotal()).isZero();
            assertThat(r.getLessonsPlannedTotal()).isZero();
            assertThat(r.getGradeCount()).isEqualTo(2);
            assertThat(r.getSubjectCount()).isEqualTo(3);
        }
    }

    private static Topic mockTopic(Long id, Integer targetLessonsCount) {
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(id);
        when(topic.getTargetLessonsCount()).thenReturn(targetLessonsCount);
        return topic;
    }
}
