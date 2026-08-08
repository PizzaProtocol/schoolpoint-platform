package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceDuplicateTest {

    @Mock
    private EditableStructureService editableStructureService;
    @Mock
    private TopicCommandService topicCommandService;
    @Mock
    private TopicQueryService topicQueryService;
    @Mock
    private Audit audit;

    private TopicService service;

    private static final Long USER_ID = 1L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long TOPIC_ID = 200L;
    private static final Long COPY_ID = 300L;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new TopicService(
                editableStructureService, topicCommandService, topicQueryService,
                new TopicAuditService(audit)
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);
    }

    private ProgramGradeSubject activePgs() {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        return pgs;
    }

    private Topic sourceTopic(ProgramGradeSubject pgs) {
        Topic source = mock(Topic.class);
        lenient().when(source.getId()).thenReturn(TOPIC_ID);
        lenient().when(source.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(source.getTitle()).thenReturn("Натуральные числа (копия)");
        lenient().when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID))
                .thenReturn(source);
        return source;
    }

    @Test
    void duplicate_resolvesSource_delegatesToCommand_auditsAndReturnsResponse() {
        ProgramGradeSubject pgs = activePgs();
        Topic source = sourceTopic(pgs);

        Topic copy = mock(Topic.class);
        when(copy.getId()).thenReturn(COPY_ID);
        when(copy.getCode()).thenReturn("TOP-000125");
        when(copy.getTitle()).thenReturn("Натуральные числа (копия)");
        when(topicCommandService.duplicate(source, USER_ID)).thenReturn(copy);

        TopicResponse response = new TopicResponse();
        when(topicQueryService.toResponse(copy)).thenReturn(response);

        TopicResponse result = service.duplicate(SUBJECT_ID, TOPIC_ID, USER_ID);

        assertThat(result).isSameAs(response);
        verify(topicCommandService).duplicate(source, USER_ID);

        ArgumentCaptor<AuditDetails> detailsCaptor = ArgumentCaptor.forClass(AuditDetails.class);
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_DUPLICATED),
                eq("TOPIC"),
                eq(String.valueOf(COPY_ID)),
                eq("Натуральные числа (копия)"),
                detailsCaptor.capture());
        verify(auditDsl).commit();

        ContentDetails details = (ContentDetails) detailsCaptor.getValue();
        assertThat(details.action()).isEqualTo("DUPLICATED");
        assertThat(details.changes())
                .extracting(ContentDetails.FieldChange::field)
                .containsExactly("sourceId", "code");
        assertThat(details.changes().get(0).newValue()).isEqualTo(String.valueOf(TOPIC_ID));
        assertThat(details.changes().get(1).newValue()).isEqualTo("TOP-000125");
    }

    @Test
    void duplicate_whenCommandFails_noAudit() {
        ProgramGradeSubject pgs = activePgs();
        Topic source = sourceTopic(pgs);
        when(topicCommandService.duplicate(source, USER_ID))
                .thenThrow(new BusinessException("Cannot duplicate"));

        assertThatThrownBy(() -> service.duplicate(SUBJECT_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(BusinessException.class);

        verifyNoInteractions(audit);
    }
}