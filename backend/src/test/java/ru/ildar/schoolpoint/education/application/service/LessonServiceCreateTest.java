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
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.LessonCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LessonServiceCreateTest {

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

    private LessonService service;

    private static final Long USER_ID = 1L;
    private static final Long TOPIC_ID = 100L;
    private static final Long NEW_TOPIC_ID = 150L;
    private static final Long LESSON_ID = 200L;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new LessonService(
                editableStructureService, lessonCommandService, lessonQueryService,
                new LessonAuditService(audit), lessonDocumentPublicationService
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);
    }

    private Topic topic(Long id) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(id);
        lenient().when(topic.getTitle()).thenReturn("Тема 1");
        return topic;
    }

    private Topic stubActiveTopic() {
        Topic topic = topic(TOPIC_ID);
        lenient().when(editableStructureService.resolveTopic(TOPIC_ID, USER_ID))
                .thenReturn(topic);
        return topic;
    }

    private LessonCreateRequest createRequest() {
        return new LessonCreateRequest(TOPIC_ID, "L-000001", "Сложение", "Описание", 45, 1);
    }

    private LessonUpdateRequest updateRequest() {
        return new LessonUpdateRequest("L-000002", "Новое название", "Новое описание", 30, 2);
    }

    private Lesson savedLesson() {
        Lesson saved = mock(Lesson.class);
        when(saved.getId()).thenReturn(LESSON_ID);
        when(saved.getTitle()).thenReturn("Сложение");
        return saved;
    }

    @Test
    void create_resolvesTopic_delegatesToCommand_auditsAndReturnsResponse() {
        Topic topic = stubActiveTopic();
        LessonCreateRequest request = createRequest();

        Lesson saved = savedLesson();
        when(lessonCommandService.create(topic, request, USER_ID)).thenReturn(saved);

        LessonResponse response = new LessonResponse();
        when(lessonQueryService.toResponse(saved)).thenReturn(response);

        LessonResponse result = service.create(TOPIC_ID, request, USER_ID);

        assertThat(result).isSameAs(response);
        verify(lessonCommandService).create(topic, request, USER_ID);
        verify(auditDsl).custom(
                eq(AuditEventType.LESSON_CREATED),
                eq("LESSON"),
                eq(String.valueOf(LESSON_ID)),
                eq("Сложение"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
        verify(lessonQueryService).toResponse(saved);
    }

    @Test
    void create_whenCommandFails_noAudit() {
        stubActiveTopic();
        when(lessonCommandService.create(any(), any(), any()))
                .thenThrow(new BusinessException("Lesson with code already exists in topic: L-000001"));

        assertThatThrownBy(() -> service.create(TOPIC_ID, createRequest(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("already exists in topic");

        verifyNoInteractions(audit);
    }

    @Test
    void update_resolvesLesson_delegatesToCommand_auditsAndReturnsResponse() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenReturn(lesson);

        LessonUpdateRequest request = updateRequest();

        Lesson saved = mock(Lesson.class);
        when(saved.getId()).thenReturn(LESSON_ID);
        when(saved.getTitle()).thenReturn("Новое название");
        when(lessonCommandService.update(lesson, request, USER_ID)).thenReturn(saved);

        LessonResponse response = new LessonResponse();
        when(lessonQueryService.toResponse(saved)).thenReturn(response);

        LessonResponse result = service.update(TOPIC_ID, LESSON_ID, request, USER_ID);

        assertThat(result).isSameAs(response);
        verify(lessonCommandService).update(lesson, request, USER_ID);
        verify(auditDsl).custom(
                eq(AuditEventType.LESSON_UPDATED),
                eq("LESSON"),
                eq(String.valueOf(LESSON_ID)),
                eq("Новое название"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }

    @Test
    void moveToTopic_resolvesLessonAndNewTopic_delegatesToCommand_auditsAndReturnsResponse() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenReturn(lesson);

        Topic newTopic = topic(NEW_TOPIC_ID);
        lenient().when(editableStructureService.resolveTopic(NEW_TOPIC_ID, USER_ID))
                .thenReturn(newTopic);

        Lesson saved = mock(Lesson.class);
        when(saved.getId()).thenReturn(LESSON_ID);
        when(saved.getTitle()).thenReturn("Сложение");
        when(lessonCommandService.moveToTopic(lesson, newTopic, USER_ID)).thenReturn(saved);

        LessonResponse response = new LessonResponse();
        when(lessonQueryService.toResponse(saved)).thenReturn(response);

        LessonResponse result = service.moveToTopic(TOPIC_ID, LESSON_ID, NEW_TOPIC_ID, USER_ID);

        assertThat(result).isSameAs(response);
        verify(lessonCommandService).moveToTopic(lesson, newTopic, USER_ID);
        verify(auditDsl).custom(
                eq(AuditEventType.LESSON_UPDATED),
                eq("LESSON"),
                eq(String.valueOf(LESSON_ID)),
                eq("Сложение"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }

    @Test
    void reorder_resolvesTopic_delegatesToCommand_auditsWithCount() {
        Topic topic = stubActiveTopic();
        ReorderRequest request = new ReorderRequest(List.of(
                new ReorderItemRequest(1L, 1),
                new ReorderItemRequest(2L, 2)
        ));
        when(lessonCommandService.reorder(topic, request, USER_ID)).thenReturn(2);

        service.reorder(TOPIC_ID, request, USER_ID);

        verify(lessonCommandService).reorder(topic, request, USER_ID);
        verify(auditDsl).custom(
                eq(AuditEventType.LESSON_UPDATED),
                eq("LESSON"),
                eq(String.valueOf(TOPIC_ID)),
                eq("Тема 1"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }
}