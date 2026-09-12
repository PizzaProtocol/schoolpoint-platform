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
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceDeleteTest {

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

    private static final Long USER_ID = 1L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long TOPIC_ID = 200L;

    private Topic topic;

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

        topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(TOPIC_ID);
        lenient().when(topic.getTitle()).thenReturn("Test Topic");
        lenient().when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID))
                .thenReturn(topic);
    }

    @Test
    void deleteTopicWithoutLessons_delegatesToCommandAndAudits() {
        when(topicCommandService.delete(topic, USER_ID)).thenReturn(topic);

        service.delete(SUBJECT_ID, TOPIC_ID, USER_ID);

        verify(topicCommandService).delete(topic, USER_ID);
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
    void deleteTopicWithLessons_commandThrows_noAudit() {
        when(topicCommandService.delete(topic, USER_ID))
                .thenThrow(new ResourceHasActiveChildrenException(
                        "Topic", "Lesson",
                        "Cannot delete topic: it has active lessons. Delete them first."));

        assertThatThrownBy(() -> service.delete(SUBJECT_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active lessons")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("Topic");
                    assertThat(children.getChildResource()).isEqualTo("Lesson");
                });

        verifyNoInteractions(audit);
    }

    @Test
    void deleteNonExistentTopic_throws404_noAudit() {
        when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID))
                .thenThrow(new NotFoundException("Topic not found: " + TOPIC_ID));

        assertThatThrownBy(() -> service.delete(SUBJECT_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Topic not found");

        verifyNoInteractions(audit);
    }
}