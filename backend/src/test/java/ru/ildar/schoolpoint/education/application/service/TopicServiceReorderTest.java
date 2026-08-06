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
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceReorderTest {

    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private TopicMapper topicMapper;
    @Mock
    private Audit audit;
    @Mock
    private TopicSnapshotService topicSnapshotService;

    private TopicService service;

    private static final Long USER_ID = 1L;
    private static final Long SUBJECT_ID = 100L;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new TopicService(
                topicRepository, programGradeSubjectRepository, lessonRepository, activityRepository,
                topicMapper, audit, topicSnapshotService,
                new ProgramGradeSubjectGuard(programGradeSubjectRepository),
                mock(ProgramStructureEditPolicy.class)
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);
    }

    private ProgramGradeSubject activePgs() {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        ProgramGrade pg = mock(ProgramGrade.class);
        Program program = mock(Program.class);
        SubjectEntity subject = mock(SubjectEntity.class);
        lenient().when(pgs.getId()).thenReturn(SUBJECT_ID);
        lenient().when(pgs.getIsActive()).thenReturn(true);
        lenient().when(pgs.isDeleted()).thenReturn(false);
        lenient().when(pgs.getProgramGrade()).thenReturn(pg);
        lenient().when(pg.isDeleted()).thenReturn(false);
        lenient().when(pg.getProgram()).thenReturn(program);
        lenient().when(program.isDeleted()).thenReturn(false);
        lenient().when(pgs.getSubject()).thenReturn(subject);
        lenient().when(subject.getName()).thenReturn("Математика 5");
        return pgs;
    }

    private Topic topic(Long id, int sortOrder) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(id);
        lenient().when(topic.getSortOrder()).thenReturn(sortOrder);
        return topic;
    }

    private ReorderRequest request(List<Topic> topicsInNewOrder) {
        List<ReorderItemRequest> items = new ArrayList<>();
        for (int i = 0; i < topicsInNewOrder.size(); i++) {
            items.add(new ReorderItemRequest(topicsInNewOrder.get(i).getId(), i + 1));
        }
        return new ReorderRequest(items);
    }

    private void stubActivePgs() {
        ProgramGradeSubject pgs = activePgs();
        when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                .thenReturn(Optional.of(pgs));
    }

    @Test
    void reorderTopics_appliesTwoPhaseRenumbering() {
        stubActivePgs();
        Topic t1 = topic(1L, 1);
        Topic t2 = topic(2L, 2);
        Topic t3 = topic(3L, 3);
        when(topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(SUBJECT_ID))
                .thenReturn(List.of(t1, t2, t3));

        service.reorder(SUBJECT_ID, request(List.of(t3, t1, t2)), USER_ID);

        verify(t1).applySortOrder(1_000_001, USER_ID);
        verify(t2).applySortOrder(1_000_002, USER_ID);
        verify(t3).applySortOrder(1_000_003, USER_ID);
        verify(t1).applySortOrder(2, USER_ID);
        verify(t2).applySortOrder(3, USER_ID);
        verify(t3).applySortOrder(1, USER_ID);
        verify(topicRepository).saveAll(List.of(t1, t2, t3));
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
    void reorderTopics_withIncompleteList_throws() {
        stubActivePgs();
        Topic t1 = topic(1L, 1);
        Topic t2 = topic(2L, 2);
        when(topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(SUBJECT_ID))
                .thenReturn(List.of(t1, t2));

        ReorderRequest partial = new ReorderRequest(List.of(new ReorderItemRequest(1L, 1)));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, partial, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cover all items");

        verify(topicRepository, never()).saveAll(any());
        verifyNoInteractions(audit);
    }

    @Test
    void reorderTopics_withForeignId_throws() {
        stubActivePgs();
        Topic t1 = topic(1L, 1);
        when(topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(SUBJECT_ID))
                .thenReturn(List.of(t1));

        ReorderRequest foreign = new ReorderRequest(List.of(new ReorderItemRequest(99L, 1)));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, foreign, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("does not belong");
    }

    @Test
    void reorderTopics_inInactiveSubject_throws() {
        ProgramGradeSubject pgs = activePgs();
        lenient().when(pgs.getIsActive()).thenReturn(false);
        when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                .thenReturn(Optional.of(pgs));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, request(List.of(topic(1L, 1))), USER_ID))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> {
                    ConflictException conflict = (ConflictException) ex;
                    assertThat(conflict.getCode()).isEqualTo("PROGRAM_GRADE_SUBJECT_INACTIVE");
                });

        verify(topicRepository, never()).findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(any());
        verifyNoInteractions(audit);
    }

    @Test
    void reorderTopics_unknownSubject_throws() {
        when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                .thenReturn(Optional.empty());

        ReorderRequest request = new ReorderRequest(List.of(new ReorderItemRequest(1L, 1)));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, request, USER_ID))
                .isInstanceOf(NotFoundException.class);

        verifyNoInteractions(audit);
    }

    @Test
    void reorderTopics_withDuplicateSortOrders_throws() {
        stubActivePgs();
        Topic t1 = topic(1L, 1);
        Topic t2 = topic(2L, 2);
        when(topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(SUBJECT_ID))
                .thenReturn(List.of(t1, t2));

        ReorderRequest duplicateOrders = new ReorderRequest(List.of(
                new ReorderItemRequest(1L, 1),
                new ReorderItemRequest(2L, 1)
        ));

        assertThatThrownBy(() -> service.reorder(SUBJECT_ID, duplicateOrders, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("unique");

        verifyNoInteractions(audit);
    }
}
