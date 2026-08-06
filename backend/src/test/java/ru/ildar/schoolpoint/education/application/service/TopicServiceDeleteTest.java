package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceDeleteTest {

    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private TopicMapper topicMapper;
    @Mock
    private Audit audit;
    @Mock
    private TopicSnapshotService topicSnapshotService;

    private TopicService service;

    private static final Long USER_ID = 1L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long TOPIC_ID = 200L;

    private Topic topic;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new TopicService(
                topicRepository, programGradeSubjectRepository, lessonRepository, activityRepository,
                topicMapper, audit, topicSnapshotService,
                new ProgramGradeSubjectGuard(programGradeSubjectRepository),
                mock(ProgramStructureEditPolicy.class)
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(TOPIC_ID);
        lenient().when(topic.getTitle()).thenReturn("Test Topic");
    }

    private void stubActiveSubject() {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        ProgramGrade pg = mock(ProgramGrade.class);
        Program program = mock(Program.class);
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        lenient().when(pgs.getIsActive()).thenReturn(true);
        lenient().when(pgs.isDeleted()).thenReturn(false);
        lenient().when(pgs.getProgramGrade()).thenReturn(pg);
        lenient().when(pg.isDeleted()).thenReturn(false);
        lenient().when(pg.getProgram()).thenReturn(program);
        lenient().when(program.isDeleted()).thenReturn(false);
        lenient().when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                .thenReturn(Optional.of(pgs));
    }

    @Test
    void deleteTopicWithoutLessons() {
        stubActiveSubject();
        when(topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(TOPIC_ID, SUBJECT_ID))
                .thenReturn(Optional.of(topic));
        when(lessonRepository.existsByTopicIdAndIsDeletedFalse(TOPIC_ID)).thenReturn(false);
        when(topicRepository.save(topic)).thenReturn(topic);

        service.delete(SUBJECT_ID, TOPIC_ID, USER_ID);

        verify(topic).markDeleted(USER_ID);
        verify(topicRepository).save(topic);
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_DELETED),
                eq("TOPIC"),
                eq(String.valueOf(TOPIC_ID)),
                eq("Test Topic"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }

    @Test
    void deleteTopicWithLessons_throws409() {
        stubActiveSubject();
        when(topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(TOPIC_ID, SUBJECT_ID))
                .thenReturn(Optional.of(topic));
        when(lessonRepository.existsByTopicIdAndIsDeletedFalse(TOPIC_ID)).thenReturn(true);

        assertThatThrownBy(() -> service.delete(SUBJECT_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active lessons")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("Topic");
                    assertThat(children.getChildResource()).isEqualTo("Lesson");
                });

        verify(topicRepository, never()).save(any());
        verifyNoInteractions(audit);
    }

    @Test
    void deleteTopicWithInactiveSubject_throws409() {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        ProgramGrade pg = mock(ProgramGrade.class);
        Program program = mock(Program.class);
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        lenient().when(pgs.getIsActive()).thenReturn(false);
        lenient().when(pgs.isDeleted()).thenReturn(false);
        lenient().when(pgs.getProgramGrade()).thenReturn(pg);
        lenient().when(pg.isDeleted()).thenReturn(false);
        lenient().when(pg.getProgram()).thenReturn(program);
        lenient().when(program.isDeleted()).thenReturn(false);
        when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                .thenReturn(Optional.of(pgs));
        when(topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(TOPIC_ID, SUBJECT_ID))
                .thenReturn(Optional.of(topic));

        assertThatThrownBy(() -> service.delete(SUBJECT_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> {
                    ConflictException conflict = (ConflictException) ex;
                    assertThat(conflict.getCode()).isEqualTo("PROGRAM_GRADE_SUBJECT_INACTIVE");
                });

        verify(topic, never()).markDeleted(any());
        verifyNoInteractions(audit);
    }

    @Test
    void deleteNonExistentTopic_throws404() {
        stubActiveSubject();
        when(topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(TOPIC_ID, SUBJECT_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(SUBJECT_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Topic not found");

        verifyNoInteractions(audit);
    }
}
