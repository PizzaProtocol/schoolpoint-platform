package ru.ildar.schoolpoint.education.application.service;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.code.TopicCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.TopicOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.lang.reflect.Field;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicCommandServiceTest {

    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private TopicSnapshotService topicSnapshotService;
    @Mock
    private TopicCodeGenerator topicCodeGenerator;

    private TopicCommandService command;

    private static final Long USER_ID = 1L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long TOPIC_ID = 200L;
    private static final Long COPY_ID = 300L;

    @BeforeEach
    void setUp() {
        TopicCopyNamingService naming = new TopicCopyNamingService(topicRepository);
        TopicFactory factory = new TopicFactory(topicCodeGenerator);
        TopicDuplicateService duplicate = new TopicDuplicateService(topicRepository, topicCodeGenerator, naming);
        TopicValidationService validation = new TopicValidationService(topicRepository, lessonRepository);
        TopicPersistenceService persistence = new TopicPersistenceService(topicRepository);
        TopicPublicationService publication = new TopicPublicationService(topicSnapshotService);
        command = new TopicCommandService(
                factory, validation, duplicate, publication,
                new TopicReorderService(persistence, new TopicOperationLogger()),
                persistence, new TopicOperationLogger());
    }

    @AfterEach
    void detachAppenders() {
        Logger logger = (Logger) LoggerFactory.getLogger(TopicOperationLogger.class);
        logger.detachAndStopAllAppenders();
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
        lenient().when(subject.getName()).thenReturn("Математика");
        return pgs;
    }

    private TopicCreateRequest topicRequest(Integer sortOrder) {
        return new TopicCreateRequest("Натуральные числа", "Описание", sortOrder, 2, null);
    }

    private TopicUpdateRequest updateRequest() {
        return new TopicUpdateRequest("Новое название", "Новое описание", 3, 5, null);
    }

    // ─── create ─────────────────────────────────────────────────────

    @Test
    void create_generatesCodeValidatesSortOrderAndSaves() {
        ProgramGradeSubject pgs = activePgs();
        when(topicCodeGenerator.generate()).thenReturn("TOP-000001");
        when(topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIsDeletedFalse(SUBJECT_ID, 1))
                .thenReturn(false);

        Topic saved = mock(Topic.class);
        when(saved.getId()).thenReturn(10L);
        when(topicRepository.save(any(Topic.class))).thenReturn(saved);

        Topic result = command.create(pgs, topicRequest(1), USER_ID);

        ArgumentCaptor<Topic> captor = ArgumentCaptor.forClass(Topic.class);
        verify(topicRepository).save(captor.capture());
        verify(topicCodeGenerator).generate();
        assertThat(result).isSameAs(saved);
        assertThat(captor.getValue().getCode()).isEqualTo("TOP-000001");
        assertThat(captor.getValue().getTitle()).isEqualTo("Натуральные числа");
        assertThat(captor.getValue().getSortOrder()).isEqualTo(1);
        assertThat(captor.getValue().getEstimatedHours()).isEqualTo(2);
        assertThat(captor.getValue().getVisibilityScope()).isEqualTo(VisibilityScope.PRIVATE);
    }

    @Test
    void create_duplicateSortOrder_throwsAndDoesNotSave() {
        ProgramGradeSubject pgs = activePgs();
        when(topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIsDeletedFalse(SUBJECT_ID, 1))
                .thenReturn(true);

        assertThatThrownBy(() -> command.create(pgs, topicRequest(1), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("sort order");

        verify(topicRepository, never()).save(any());
        verify(topicCodeGenerator, never()).generate();
    }

    // ─── update ─────────────────────────────────────────────────────

    @Test
    void update_validatesSortOrderExcludingItselfAndSaves() {
        ProgramGradeSubject pgs = activePgs();
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(TOPIC_ID);
        when(topic.getProgramGradeSubject()).thenReturn(pgs);
        when(topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(
                SUBJECT_ID, 3, TOPIC_ID)).thenReturn(false);

        TopicUpdateRequest request = updateRequest();
        Topic saved = mock(Topic.class);
        when(topicRepository.save(topic)).thenReturn(saved);

        Topic result = command.update(topic, request, USER_ID);

        verify(topicRepository).existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(
                SUBJECT_ID, 3, TOPIC_ID);
        verify(topic).update("Новое название", "Новое описание", 3, 5, null, USER_ID);
        verify(topicRepository).save(topic);
        assertThat(result).isSameAs(saved);
    }

    @Test
    void update_duplicateSortOrder_throwsBeforeMutation() {
        ProgramGradeSubject pgs = activePgs();
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(TOPIC_ID);
        when(topic.getProgramGradeSubject()).thenReturn(pgs);
        when(topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(
                SUBJECT_ID, 3, TOPIC_ID)).thenReturn(true);

        assertThatThrownBy(() -> command.update(topic, updateRequest(), USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("sort order");

        verify(topic, never()).update(any(), any(), any(), any(), any(), any());
        verify(topicRepository, never()).save(any());
    }

    // ─── delete ─────────────────────────────────────────────────────

    @Test
    void delete_withoutLessons_marksDeletedAndSaves() {
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(TOPIC_ID);
        when(lessonRepository.existsByTopicIdAndIsDeletedFalse(TOPIC_ID)).thenReturn(false);
        when(topicRepository.save(topic)).thenReturn(topic);

        Topic result = command.delete(topic, USER_ID);

        verify(topic).markDeleted(USER_ID);
        verify(topicRepository).save(topic);
        assertThat(result).isSameAs(topic);
    }

    @Test
    void delete_withActiveLessons_throws409() {
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(TOPIC_ID);
        when(lessonRepository.existsByTopicIdAndIsDeletedFalse(TOPIC_ID)).thenReturn(true);

        assertThatThrownBy(() -> command.delete(topic, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active lessons");

        verify(topic, never()).markDeleted(any());
        verify(topicRepository, never()).save(any());
    }

    // ─── duplicate ──────────────────────────────────────────────────

    private Topic sourceTopic() {
        Topic source = new Topic(
                activePgs(), "TOP-000124", "Натуральные числа", "Описание раздела",
                2, 4, null, VisibilityScope.PUBLIC, USER_ID);
        assignId(source, TOPIC_ID);
        return source;
    }

    private void stubSaveAssignsCopyId() {
        when(topicRepository.save(any(Topic.class))).thenAnswer(invocation -> {
            Topic topic = invocation.getArgument(0);
            assignId(topic, COPY_ID);
            return topic;
        });
    }

    private Topic captureSaved() {
        ArgumentCaptor<Topic> captor = ArgumentCaptor.forClass(Topic.class);
        verify(topicRepository).save(captor.capture());
        return captor.getValue();
    }

    private void stubDuplicateCommon() {
        when(topicCodeGenerator.generate()).thenReturn("TOP-000125");
        when(topicRepository.existsByProgramGradeSubjectIdAndTitleAndIsDeletedFalse(any(), any())).thenReturn(false);
        when(topicRepository.maxSortOrderByProgramGradeSubjectId(SUBJECT_ID)).thenReturn(2);
    }

    @Test
    void duplicate_createsCopyWithNewCodeAndNextSortOrder() {
        stubSaveAssignsCopyId();
        stubDuplicateCommon();
        Topic source = sourceTopic();

        command.duplicate(source, USER_ID);

        Topic copy = captureSaved();
        assertThat(copy.getCode()).isEqualTo("TOP-000125");
        assertThat(copy.getCode()).isNotEqualTo("TOP-000124");
        assertThat(copy.getSortOrder()).isEqualTo(3);
        assertThat(copy.getTitle()).isEqualTo("Натуральные числа (копия)");
    }

    @Test
    void duplicate_titleIncrementsCopyNumber() {
        stubSaveAssignsCopyId();
        when(topicCodeGenerator.generate()).thenReturn("TOP-000124");
        when(topicRepository.existsByProgramGradeSubjectIdAndTitleAndIsDeletedFalse(
                SUBJECT_ID, "Натуральные числа (копия)")).thenReturn(true);
        when(topicRepository.existsByProgramGradeSubjectIdAndTitleAndIsDeletedFalse(
                SUBJECT_ID, "Натуральные числа (копия 2)")).thenReturn(false);
        when(topicRepository.maxSortOrderByProgramGradeSubjectId(SUBJECT_ID)).thenReturn(2);
        Topic source = sourceTopic();

        command.duplicate(source, USER_ID);

        Topic copy = captureSaved();
        assertThat(copy.getTitle()).isEqualTo("Натуральные числа (копия 2)");
    }

    @Test
    void duplicate_preservesBusinessFieldsAndResetsLifecycle() {
        Topic source = sourceTopic();
        source.publish(true, UUID.randomUUID(), USER_ID);
        stubSaveAssignsCopyId();
        stubDuplicateCommon();

        command.duplicate(source, USER_ID);

        Topic copy = captureSaved();
        assertThat(copy.getDescription()).isEqualTo("Описание раздела");
        assertThat(copy.getEstimatedHours()).isEqualTo(4);
        assertThat(copy.getVisibilityScope()).isEqualTo(VisibilityScope.PUBLIC);
        assertThat(copy.getStatus().name()).isEqualTo("DRAFT");
        assertThat(copy.getCurrentVersion()).isEqualTo(1);
        assertThat(copy.getPublishedVersion()).isNull();
        assertThat(copy.getSnapshotId()).isNull();
    }

    @Test
    void duplicate_writesLog() {
        stubSaveAssignsCopyId();
        stubDuplicateCommon();
        Topic source = sourceTopic();

        Logger logger = (Logger) LoggerFactory.getLogger(TopicOperationLogger.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        command.duplicate(source, USER_ID);

        List<String> messages = appender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
        assertThat(messages)
                .anyMatch(m -> m.contains("Topic duplicated successfully"))
                .anyMatch(m -> m.contains("subjectId=" + SUBJECT_ID))
                .anyMatch(m -> m.contains("sourceId=" + TOPIC_ID))
                .anyMatch(m -> m.contains("newId=" + COPY_ID))
                .anyMatch(m -> m.contains("code=TOP-000125"))
                .anyMatch(m -> m.contains("title=\"Натуральные числа (копия)\""));
    }

    // ─── publish ────────────────────────────────────────────────────

    @Test
    void publish_createsSnapshotAndSaves() {
        ProgramGradeSubject pgs = activePgs();
        Topic topic = mock(Topic.class);
        when(topic.getProgramGradeSubject()).thenReturn(pgs);
        UUID snapshot = UUID.randomUUID();
        when(topicSnapshotService.createSnapshot(topic)).thenReturn(snapshot);
        when(topicRepository.save(topic)).thenReturn(topic);

        Topic result = command.publish(topic, USER_ID);

        verify(topic).publish(true, snapshot, USER_ID);
        verify(topicRepository).save(topic);
        assertThat(result).isSameAs(topic);
    }

    // ─── archive / restore / changeVisibility ───────────────────────

    @Test
    void archive_appliesTransitionAndSaves() {
        Topic topic = mock(Topic.class);
        when(topicRepository.save(topic)).thenReturn(topic);

        command.archive(topic, USER_ID);

        verify(topic).archive(USER_ID);
        verify(topicRepository).save(topic);
    }

    @Test
    void restore_appliesTransitionAndSaves() {
        Topic topic = mock(Topic.class);
        when(topicRepository.save(topic)).thenReturn(topic);

        command.restore(topic, USER_ID);

        verify(topic).restore(USER_ID);
        verify(topicRepository).save(topic);
    }

    @Test
    void changeVisibility_appliesScopeAndSaves() {
        Topic topic = mock(Topic.class);
        when(topicRepository.save(topic)).thenReturn(topic);

        command.changeVisibility(topic, VisibilityScope.PUBLIC, USER_ID);

        verify(topic).changeVisibility(VisibilityScope.PUBLIC, USER_ID);
        verify(topicRepository).save(topic);
    }

    // ─── reorder ─────────────────────────────────────────────────────

    private Topic topic(Long id, int sortOrder) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(id);
        lenient().when(topic.getSortOrder()).thenReturn(sortOrder);
        return topic;
    }

    private ReorderRequest request(List<Topic> topicsInNewOrder) {
        List<ReorderItemRequest> items = new java.util.ArrayList<>();
        for (int i = 0; i < topicsInNewOrder.size(); i++) {
            items.add(new ReorderItemRequest(topicsInNewOrder.get(i).getId(), i + 1));
        }
        return new ReorderRequest(items);
    }

    @Test
    void reorder_appliesTwoPhaseRenumberingAndReturnsCount() {
        Topic t1 = topic(1L, 1);
        Topic t2 = topic(2L, 2);
        Topic t3 = topic(3L, 3);
        when(topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(SUBJECT_ID))
                .thenReturn(List.of(t1, t2, t3));

        int count = command.reorder(activePgs(), request(List.of(t3, t1, t2)), USER_ID);

        assertThat(count).isEqualTo(3);
        verify(t1).applySortOrder(1_000_001, USER_ID);
        verify(t2).applySortOrder(1_000_002, USER_ID);
        verify(t3).applySortOrder(1_000_003, USER_ID);
        verify(t1).applySortOrder(2, USER_ID);
        verify(t2).applySortOrder(3, USER_ID);
        verify(t3).applySortOrder(1, USER_ID);
        verify(topicRepository).saveAll(List.of(t1, t2, t3));
    }

    @Test
    void reorder_withIncompleteList_throwsAndDoesNotSave() {
        Topic t1 = topic(1L, 1);
        Topic t2 = topic(2L, 2);
        when(topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(SUBJECT_ID))
                .thenReturn(List.of(t1, t2));

        ReorderRequest partial = new ReorderRequest(List.of(new ReorderItemRequest(1L, 1)));

        assertThatThrownBy(() -> command.reorder(activePgs(), partial, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cover all items");

        verify(topicRepository, never()).saveAll(any());
    }

    // ─── helpers ────────────────────────────────────────────────────

    private static void assignId(Topic topic, Long id) {
        try {
            Field field = ContentBaseEntity.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(topic, id);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("Cannot set entity id", e);
        }
    }
}