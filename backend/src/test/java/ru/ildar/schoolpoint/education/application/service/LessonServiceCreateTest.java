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
import ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest;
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
    @Mock
    private LessonReadinessService lessonReadinessService;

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
                new LessonAuditService(audit), lessonDocumentPublicationService,
                lessonReadinessService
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

    private Lesson savedLesson(String title) {
        Lesson saved = mock(Lesson.class);
        lenient().when(saved.getId()).thenReturn(LESSON_ID);
        lenient().when(saved.getTitle()).thenReturn(title);
        lenient().when(saved.getCode()).thenReturn("LES-000042");
        return saved;
    }

    private LessonUpdateRequest updateRequest() {
        return new LessonUpdateRequest("Новое название", "Новое описание", 30);
    }

    @Test
    void create_resolvesTopic_delegatesToCommand_auditsAndReturnsResponse() {
        Topic topic = stubActiveTopic();

        Lesson saved = savedLesson("Сложение");
        when(lessonCommandService.createDraft(topic, USER_ID)).thenReturn(saved);

        LessonResponse response = new LessonResponse();
        when(lessonQueryService.toResponse(saved)).thenReturn(response);

        LessonResponse result = service.create(TOPIC_ID, USER_ID);

        assertThat(result).isSameAs(response);
        verify(lessonCommandService).createDraft(topic, USER_ID);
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
    void create_draftWithoutTitle_auditFallsBackToCode() {
        Topic topic = stubActiveTopic();

        Lesson saved = savedLesson(null);
        when(lessonCommandService.createDraft(topic, USER_ID)).thenReturn(saved);

        service.create(TOPIC_ID, USER_ID);

        verify(auditDsl).custom(
                eq(AuditEventType.LESSON_CREATED),
                eq("LESSON"),
                eq(String.valueOf(LESSON_ID)),
                eq("LES-000042"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }

    @Test
    void create_whenCommandFails_noAudit() {
        stubActiveTopic();
        when(lessonCommandService.createDraft(any(), any()))
                .thenThrow(new BusinessException("Something failed"));

        assertThatThrownBy(() -> service.create(TOPIC_ID, USER_ID))
                .isInstanceOf(BusinessException.class);

        verifyNoInteractions(audit);
    }

    @Test
    void update_resolvesLesson_delegatesToCommand_auditsAndReturnsResponse() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenReturn(lesson);

        LessonUpdateRequest request = updateRequest();

        Lesson saved = savedLesson("Новое название");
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
    void patch_resolvesLesson_delegatesToCommand_auditsAndReturnsResponse() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenReturn(lesson);

        LessonPatchRequest request = new LessonPatchRequest();
        request.setTitle("Сложение");

        Lesson saved = savedLesson("Сложение");
        when(lessonCommandService.patch(lesson, request, USER_ID)).thenReturn(saved);

        LessonResponse response = new LessonResponse();
        when(lessonQueryService.toResponse(saved)).thenReturn(response);

        LessonResponse result = service.patch(TOPIC_ID, LESSON_ID, request, USER_ID);

        assertThat(result).isSameAs(response);
        verify(lessonCommandService).patch(lesson, request, USER_ID);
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
    void moveToTopic_resolvesLessonAndNewTopic_delegatesToCommand_auditsAndReturnsResponse() {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        lenient().when(editableStructureService.resolveLesson(TOPIC_ID, LESSON_ID, USER_ID))
                .thenReturn(lesson);

        Topic newTopic = topic(NEW_TOPIC_ID);
        lenient().when(editableStructureService.resolveTopic(NEW_TOPIC_ID, USER_ID))
                .thenReturn(newTopic);

        Lesson saved = savedLesson("Сложение");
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