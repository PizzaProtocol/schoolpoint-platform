package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.education.application.dto.TopicPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("TopicService.patch: аудит TOPIC_UPDATED")
class TopicServicePatchTest {

    private static final Long USER_ID = 1L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long TOPIC_ID = 42L;
    private static final String TOPIC_TITLE = "Тема";

    @Mock
    private EditableStructureService editableStructureService;
    @Mock
    private TopicCommandService topicCommandService;
    @Mock
    private TopicQueryService topicQueryService;
    @Mock
    private Audit audit;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;

    private TopicService service;
    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new TopicService(
                editableStructureService, topicCommandService, topicQueryService,
                new TopicAuditService(audit), programGradeSubjectRepository
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);
    }

    private Topic stubResolvedTopic(Integer currentTargetLessonsCount) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getTargetLessonsCount()).thenReturn(currentTargetLessonsCount);
        when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID)).thenReturn(topic);
        return topic;
    }

    private Topic stubSavedTopic(Integer newTargetLessonsCount) {
        Topic saved = mock(Topic.class);
        lenient().when(saved.getId()).thenReturn(TOPIC_ID);
        lenient().when(saved.getTitle()).thenReturn(TOPIC_TITLE);
        lenient().when(saved.getTargetLessonsCount()).thenReturn(newTargetLessonsCount);
        TopicResponse response = new TopicResponse();
        lenient().when(topicQueryService.toResponse(saved)).thenReturn(response);
        return saved;
    }

    @Test
    @DisplayName("partial-обновление targetLessonsCount: пишется TOPIC_UPDATED с old/new значениями")
    void patch_partialUpdate_recordsTopicUpdatedAuditWithChanges() {
        Topic existing = stubResolvedTopic(10);
        Topic saved = stubSavedTopic(25);
        TopicPatchRequest request = new TopicPatchRequest();
        request.setTargetLessonsCount(25);
        when(topicCommandService.patch(existing, request, USER_ID)).thenReturn(saved);

        service.patch(SUBJECT_ID, TOPIC_ID, request, USER_ID);

        ArgumentCaptor<ContentDetails> detailsCaptor = ArgumentCaptor.forClass(ContentDetails.class);
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_UPDATED),
                eq("TOPIC"),
                eq(String.valueOf(TOPIC_ID)),
                eq(TOPIC_TITLE),
                detailsCaptor.capture()
        );
        verify(auditDsl).commit();
        verify(topicCommandService).patch(existing, request, USER_ID);
        verify(topicQueryService).toResponse(saved);

        ContentDetails details = detailsCaptor.getValue();
        assertThat(details.changes()).containsExactly(
                new ContentDetails.FieldChange("targetLessonsCount", 10, 25)
        );
    }

    @Test
    @DisplayName("явный null в PATCH: пишется TOPIC_UPDATED с old=значение, new=null")
    void patch_explicitNullTargetLessonsCount_recordsTopicUpdatedAuditWithNullChange() {
        Topic existing = stubResolvedTopic(10);
        Topic saved = stubSavedTopic(null);
        TopicPatchRequest request = new TopicPatchRequest();
        request.setTargetLessonsCount(null);
        when(topicCommandService.patch(existing, request, USER_ID)).thenReturn(saved);

        service.patch(SUBJECT_ID, TOPIC_ID, request, USER_ID);

        ArgumentCaptor<ContentDetails> detailsCaptor = ArgumentCaptor.forClass(ContentDetails.class);
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_UPDATED),
                eq("TOPIC"),
                eq(String.valueOf(TOPIC_ID)),
                eq(TOPIC_TITLE),
                detailsCaptor.capture()
        );
        verify(auditDsl).commit();
        verify(topicCommandService).patch(existing, request, USER_ID);

        ContentDetails details = detailsCaptor.getValue();
        assertThat(details.changes()).containsExactly(
                new ContentDetails.FieldChange("targetLessonsCount", 10, null)
        );
    }
}
