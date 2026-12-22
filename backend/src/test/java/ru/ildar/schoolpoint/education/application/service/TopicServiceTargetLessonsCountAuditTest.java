package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentMatcher;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.argThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TopicServiceTargetLessonsCountAuditTest {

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
        lenient().when(auditDsl.by(any(), isNull(), isNull(), isNull())).thenReturn(auditDsl);
    }

    private ProgramGradeSubject stubActivePgs() {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        Program program = mock(Program.class);
        lenient().when(program.isPublished()).thenReturn(false);
        ProgramGrade programGrade = mock(ProgramGrade.class);
        lenient().when(programGrade.getProgram()).thenReturn(program);
        lenient().when(pgs.getProgramGrade()).thenReturn(programGrade);
        lenient().when(programGradeSubjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(pgs));
        return pgs;
    }

    private Topic topicWithTargetLessons(Integer targetLessonsCount) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(TOPIC_ID);
        lenient().when(topic.getTitle()).thenReturn("Тема");
        lenient().when(topic.getTargetLessonsCount()).thenReturn(targetLessonsCount);
        return topic;
    }

    @Test
    void update_targetLessonsCountChanged_writesAuditWithOldAndNew() {
        stubActivePgs();
        Topic topic = topicWithTargetLessons(5);
        Topic saved = topicWithTargetLessons(10);
        TopicUpdateRequest request = new TopicUpdateRequest("Новое название", "Новое описание", 3, 5, 10);
        lenient().when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID)).thenReturn(topic);
        lenient().when(topicCommandService.update(topic, request, USER_ID)).thenReturn(saved);
        lenient().when(topicQueryService.toResponse(saved)).thenReturn(new TopicResponse());

        service.update(SUBJECT_ID, TOPIC_ID, request, USER_ID);

        // recordUpdated is called once (generic TOPIC_UPDATED), then recordTargetLessonsCountChanged
        // So commit() is called 2 times total
        verify(auditDsl, times(2)).commit();
        verify(auditDsl, times(2)).by(USER_ID, null, null, null);
    }

    @Test
    void update_targetLessonsCountResetToNull_writesAuditWithNullNewValue() {
        stubActivePgs();
        Topic topic = topicWithTargetLessons(5);
        Topic saved = topicWithTargetLessons(null);
        TopicUpdateRequest request = new TopicUpdateRequest("Новое название", "Новое описание", 3, 5, null);
        lenient().when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID)).thenReturn(topic);
        lenient().when(topicCommandService.update(topic, request, USER_ID)).thenReturn(saved);
        lenient().when(topicQueryService.toResponse(saved)).thenReturn(new TopicResponse());

        service.update(SUBJECT_ID, TOPIC_ID, request, USER_ID);

        verify(auditDsl, times(2)).commit();
        verify(auditDsl, times(2)).by(USER_ID, null, null, null);

        // Verify the targetLessonsCount change audit specifically
        verify(auditDsl).custom(
                eq(AuditEventType.TOPIC_UPDATED),
                eq("TOPIC"),
                eq(String.valueOf(TOPIC_ID)),
                eq("Тема"),
                argThat((ArgumentMatcher<ContentDetails>) details ->
                        details.changes() != null
                        && details.changes().size() == 1
                        && "targetLessonsCount".equals(details.changes().get(0).field())
                        && Integer.valueOf(5).equals(details.changes().get(0).oldValue())
                        && details.changes().get(0).newValue() == null
                )
        );
    }

    @Test
    void update_targetLessonsCountUnchanged_noAdditionalAudit() {
        stubActivePgs();
        Topic topic = topicWithTargetLessons(5);
        Topic saved = topicWithTargetLessons(5);
        TopicUpdateRequest request = new TopicUpdateRequest("Новое название", "Новое описание", 3, 5, 5);
        lenient().when(editableStructureService.resolveTopic(SUBJECT_ID, TOPIC_ID, USER_ID)).thenReturn(topic);
        lenient().when(topicCommandService.update(topic, request, USER_ID)).thenReturn(saved);
        lenient().when(topicQueryService.toResponse(saved)).thenReturn(new TopicResponse());

        service.update(SUBJECT_ID, TOPIC_ID, request, USER_ID);

        // Only recordUpdated is called (1 commit), recordTargetLessonsCountChanged is NOT called
        verify(auditDsl, times(1)).commit();
        verify(topicCommandService).update(topic, request, USER_ID);
    }
}
