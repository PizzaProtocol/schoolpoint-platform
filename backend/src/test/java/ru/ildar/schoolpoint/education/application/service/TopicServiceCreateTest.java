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
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceCreateTest {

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
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        lenient().when(editableStructureService.resolveProgramGradeSubject(SUBJECT_ID, USER_ID))
                .thenReturn(pgs);
        Program program = mock(Program.class);
        lenient().when(program.isPublished()).thenReturn(false);
        ProgramGrade programGrade = mock(ProgramGrade.class);
        lenient().when(programGrade.getProgram()).thenReturn(program);
        lenient().when(pgs.getProgramGrade()).thenReturn(programGrade);
        lenient().when(programGradeSubjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(pgs));
        return pgs;
    }

    private TopicCreateRequest topicRequest(Integer sortOrder) {
        return new TopicCreateRequest(
                "Натуральные числа",
                "Описание",
                sortOrder,
                2,
                null
        );
    }

    @Test
    void create_resolvesSubject_delegatesToCommand_auditsAndReturnsResponse() {
        ProgramGradeSubject pgs = stubActivePgs();
        TopicCreateRequest request = topicRequest(1);

        Topic saved = mock(Topic.class);
        when(saved.getId()).thenReturn(10L);
        when(saved.getTitle()).thenReturn("Натуральные числа");
        when(topicCommandService.create(pgs, request, USER_ID)).thenReturn(saved);

        TopicResponse response = new TopicResponse();
        when(topicQueryService.toResponse(saved)).thenReturn(response);

        TopicResponse result = service.create(SUBJECT_ID, request, USER_ID);

        assertThat(result).isSameAs(response);
        verify(topicCommandService).create(pgs, request, USER_ID);
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_CREATED),
                eq("TOPIC"),
                eq("10"),
                eq("Натуральные числа"),
                any(ContentDetails.class)
        );
        verify(auditDsl).commit();
        verify(topicQueryService).toResponse(saved);
    }

    @Test
    void create_whenCommandFails_noAudit() {
        stubActivePgs();
        when(topicCommandService.create(any(), any(), any()))
                .thenThrow(new BusinessException("Topic with sort order already exists in this subject: 1"));

        assertThatThrownBy(() -> service.create(SUBJECT_ID, topicRequest(1), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("sort order");

        verifyNoInteractions(audit);
    }
}
