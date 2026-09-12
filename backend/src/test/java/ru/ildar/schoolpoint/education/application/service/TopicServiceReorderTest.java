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
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceReorderTest {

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

    private ProgramGradeSubject stubActivePgs() {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        ProgramGrade pg = mock(ProgramGrade.class);
        SubjectEntity subject = mock(SubjectEntity.class);
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        lenient().when(pgs.getProgramGrade()).thenReturn(pg);
        lenient().when(pg.isDeleted()).thenReturn(false);
        lenient().when(pgs.getSubject()).thenReturn(subject);
        lenient().when(subject.getName()).thenReturn("Математика 5");
        lenient().when(editableStructureService.resolveProgramGradeSubject(SUBJECT_ID, USER_ID))
                .thenReturn(pgs);
        return pgs;
    }

    private ReorderRequest request(List<Topic> topicsInNewOrder) {
        List<ReorderItemRequest> items = new ArrayList<>();
        for (int i = 0; i < topicsInNewOrder.size(); i++) {
            items.add(new ReorderItemRequest(topicsInNewOrder.get(i).getId(), i + 1));
        }
        return new ReorderRequest(items);
    }

    @Test
    void reorderTopics_resolvesSubject_delegatesToCommandAndAudits() {
        ProgramGradeSubject pgs = stubActivePgs();
        Topic t1 = mock(Topic.class);
        when(t1.getId()).thenReturn(1L);
        Topic t2 = mock(Topic.class);
        when(t2.getId()).thenReturn(2L);
        Topic t3 = mock(Topic.class);
        when(t3.getId()).thenReturn(3L);

        ReorderRequest request = request(List.of(t3, t1, t2));
        when(topicCommandService.reorder(pgs, request, USER_ID)).thenReturn(3);

        service.reorder(SUBJECT_ID, request, USER_ID);

        verify(topicCommandService).reorder(pgs, request, USER_ID);
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_UPDATED),
                eq("TOPIC"),
                eq(String.valueOf(SUBJECT_ID)),
                eq("Математика 5"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
    }

    @Test
    void reorderTopics_whenCommandThrows_noAudit() {
        ProgramGradeSubject pgs = stubActivePgs();
        ReorderRequest request = new ReorderRequest(List.of(new ReorderItemRequest(1L, 1)));
        when(topicCommandService.reorder(pgs, request, USER_ID))
                .thenThrow(new BusinessException("Reorder must cover all items of the parent"));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, request, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cover all items");

        verifyNoInteractions(audit);
    }

    @Test
    void reorderTopics_unknownSubject_throws404_noAudit() {
        when(editableStructureService.resolveProgramGradeSubject(SUBJECT_ID, USER_ID))
                .thenThrow(new NotFoundException("ProgramGradeSubject not found: " + SUBJECT_ID));

        ReorderRequest request = new ReorderRequest(List.of(new ReorderItemRequest(1L, 1)));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, request, USER_ID))
                .isInstanceOf(NotFoundException.class);

        verifyNoInteractions(audit);
    }
}