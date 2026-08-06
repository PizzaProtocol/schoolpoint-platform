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
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.mapper.LessonMapper;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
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
class LessonServiceDeleteTest {

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private LessonMapper lessonMapper;
    @Mock
    private Audit audit;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;

    private LessonService service;

    private static final Long USER_ID = 1L;
    private static final Long TOPIC_ID = 100L;
    private static final Long LESSON_ID = 200L;

    private Lesson lesson;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new LessonService(
                lessonRepository, topicRepository, activityRepository,
                lessonMapper, audit,
                new ProgramGradeSubjectGuard(programGradeSubjectRepository),
                mock(ProgramStructureEditPolicy.class)
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        ProgramGrade pg = mock(ProgramGrade.class);
        Program program = mock(Program.class);
        lenient().when(pgs.getIsActive()).thenReturn(true);
        lenient().when(pgs.isDeleted()).thenReturn(false);
        lenient().when(pgs.getProgramGrade()).thenReturn(pg);
        lenient().when(pg.isDeleted()).thenReturn(false);
        lenient().when(pg.getProgram()).thenReturn(program);
        lenient().when(program.isDeleted()).thenReturn(false);

        Topic topic = mock(Topic.class);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);

        lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(lesson.getTitle()).thenReturn("Test Lesson");
        lenient().when(lesson.getTopic()).thenReturn(topic);
    }

    @Test
    void deleteLessonWithoutActivities() {
        when(lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(LESSON_ID, TOPIC_ID))
                .thenReturn(Optional.of(lesson));
        when(activityRepository.existsByLessonIdAndIsDeletedFalse(LESSON_ID)).thenReturn(false);
        when(lessonRepository.save(lesson)).thenReturn(lesson);

        service.delete(TOPIC_ID, LESSON_ID, USER_ID);

        verify(lesson).markDeleted(USER_ID);
        verify(lessonRepository).save(lesson);
        verify(auditDsl).custom(
                eq(AuditEventType.LESSON_DELETED),
                eq("LESSON"),
                eq(String.valueOf(LESSON_ID)),
                eq("Test Lesson"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }

    @Test
    void deleteLessonWithActivities_throws409() {
        when(lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(LESSON_ID, TOPIC_ID))
                .thenReturn(Optional.of(lesson));
        when(activityRepository.existsByLessonIdAndIsDeletedFalse(LESSON_ID)).thenReturn(true);

        assertThatThrownBy(() -> service.delete(TOPIC_ID, LESSON_ID, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active activities")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("Lesson");
                    assertThat(children.getChildResource()).isEqualTo("Activity");
                });

        verify(lessonRepository, never()).save(any());
        verifyNoInteractions(audit);
    }

    @Test
    void deleteNonExistentLesson_throws404() {
        when(lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(LESSON_ID, TOPIC_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(TOPIC_ID, LESSON_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Lesson not found");

        verifyNoInteractions(audit);
    }
}
