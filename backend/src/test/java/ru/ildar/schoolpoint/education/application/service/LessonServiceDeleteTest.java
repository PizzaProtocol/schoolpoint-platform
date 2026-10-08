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
import ru.ildar.schoolpoint.education.domain.model.Lesson;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LessonServiceDeleteTest {

    @Mock
    private EditableStructureService editableStructureService;
    @Mock
    private LessonCommandService lessonCommandService;
    @Mock
    private LessonQueryService lessonQueryService;
    @Mock
    private Audit audit;
    @Mock
    private LessonDocumentPublicationService lessonDocumentPublicationService;
    @Mock
    private LessonReadinessService lessonReadinessService;

    private LessonService service;

    private static final Long USER_ID = 1L;
    private static final Long TOPIC_ID = 100L;
    private static final Long LESSON_ID = 200L;

    private Lesson lesson;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new LessonService(
                editableStructureService, lessonCommandService, lessonQueryService,
                new LessonAuditService(audit), lessonDocumentPublicationService,
                lessonReadinessService
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(lesson.getTitle()).thenReturn("Test Lesson");
        lenient().when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenReturn(lesson);
    }

    @Test
    void deleteLessonWithoutActivities_delegatesToCommandAndAudits() {
        when(lessonCommandService.delete(lesson, USER_ID)).thenReturn(lesson);

        service.delete(TOPIC_ID, LESSON_ID, USER_ID);

        verify(lessonCommandService).delete(lesson, USER_ID);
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
    void deleteLessonWithActivities_commandThrows_noAudit() {
        when(lessonCommandService.delete(lesson, USER_ID))
                .thenThrow(new ResourceHasActiveChildrenException(
                        "Lesson", "Activity",
                        "Cannot delete lesson: it has active activities. Delete them first."));

        assertThatThrownBy(() -> service.delete(TOPIC_ID, LESSON_ID, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active activities")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("Lesson");
                    assertThat(children.getChildResource()).isEqualTo("Activity");
                });

        verifyNoInteractions(audit);
    }

    @Test
    void deleteNonExistentLesson_throws404_noAudit() {
        when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenThrow(new NotFoundException("Lesson not found: " + LESSON_ID));

        assertThatThrownBy(() -> service.delete(TOPIC_ID, LESSON_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Lesson not found");

        verifyNoInteractions(audit);
    }
}