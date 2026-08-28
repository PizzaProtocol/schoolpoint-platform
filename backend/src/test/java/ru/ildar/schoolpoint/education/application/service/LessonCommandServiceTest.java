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
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.code.LessonCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.LessonOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationHomeworkRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LessonCommandServiceTest {

    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private EducationHomeworkRepository homeworkRepository;
    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private LessonCodeGenerator lessonCodeGenerator;

    private LessonCommandService command;

    private static final Long USER_ID = 1L;
    private static final Long TOPIC_ID = 100L;
    private static final Long NEW_TOPIC_ID = 150L;
    private static final Long LESSON_ID = 200L;

    @BeforeEach
    void setUp() {
        LessonValidationService validation = new LessonValidationService(lessonRepository, activityRepository, homeworkRepository);
        LessonPersistenceService persistence = new LessonPersistenceService(lessonRepository);
        LessonOperationLogger logger = new LessonOperationLogger();
        command = new LessonCommandService(
                validation, new LessonFactory(), persistence,
                new LessonReorderService(persistence, logger), logger,
                topicRepository, lessonRepository, lessonCodeGenerator);
    }

    @AfterEach
    void detachAppenders() {
        Logger logger = (Logger) LoggerFactory.getLogger(LessonOperationLogger.class);
        logger.detachAndStopAllAppenders();
    }

    private Topic topic(Long id) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(id);
        return topic;
    }

    private Lesson lessonWithTopic(Long lessonId, String code, Topic topic) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(lessonId);
        lenient().when(lesson.getCode()).thenReturn(code);
        lenient().when(lesson.getTopic()).thenReturn(topic);
        return lesson;
    }

    private LessonUpdateRequest updateRequest() {
        return new LessonUpdateRequest("Новое название", "Новое описание", 30);
    }

    // ─── createDraft ─────────────────────────────────────────────────

    @Test
    void createDraft_locksTopic_generatesCodeAndSortOrder_createsEmptyDraft() {
        Topic topic = topic(TOPIC_ID);
        when(topicRepository.findByIdForUpdate(TOPIC_ID)).thenReturn(Optional.of(topic));
        when(lessonCodeGenerator.generate()).thenReturn("LES-000042");
        when(lessonRepository.maxSortOrderByTopicId(TOPIC_ID)).thenReturn(3);

        Lesson saved = mock(Lesson.class);
        when(lessonRepository.save(any(Lesson.class))).thenReturn(saved);

        Lesson result = command.createDraft(topic, USER_ID);

        verify(topicRepository).findByIdForUpdate(TOPIC_ID);
        verify(lessonCodeGenerator).generate();
        verify(lessonRepository).maxSortOrderByTopicId(TOPIC_ID);

        ArgumentCaptor<Lesson> captor = ArgumentCaptor.forClass(Lesson.class);
        verify(lessonRepository).save(captor.capture());
        Lesson created = captor.getValue();
        assertThat(created.getCode()).isEqualTo("LES-000042");
        assertThat(created.getSortOrder()).isEqualTo(4);
        assertThat(created.getTitle()).isNull();
        assertThat(created.getDescription()).isNull();
        assertThat(created.getEstimatedMinutes()).isNull();
        assertThat(result).isSameAs(saved);
    }

    @Test
    void createDraft_emptyTopic_assignsSortOrderOne() {
        Topic topic = topic(TOPIC_ID);
        when(topicRepository.findByIdForUpdate(TOPIC_ID)).thenReturn(Optional.of(topic));
        when(lessonCodeGenerator.generate()).thenReturn("LES-000001");
        when(lessonRepository.maxSortOrderByTopicId(TOPIC_ID)).thenReturn(0);
        when(lessonRepository.save(any(Lesson.class))).thenReturn(mock(Lesson.class));

        command.createDraft(topic, USER_ID);

        ArgumentCaptor<Lesson> captor = ArgumentCaptor.forClass(Lesson.class);
        verify(lessonRepository).save(captor.capture());
        assertThat(captor.getValue().getSortOrder()).isEqualTo(1);
        assertThat(captor.getValue().getCode()).isEqualTo("LES-000001");
    }

    @Test
    void createDraft_topicNotFound_throwsAndDoesNotSave() {
        Topic topic = topic(TOPIC_ID);
        when(topicRepository.findByIdForUpdate(TOPIC_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> command.createDraft(topic, USER_ID))
                .isInstanceOf(ru.ildar.schoolpoint.common.exception.NotFoundException.class);

        verify(lessonRepository, never()).save(any());
    }

    // ─── update (PUT full replacement) ───────────────────────────────

    @Test
    void update_replacesMetadataAndSaves() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);

        Lesson saved = mock(Lesson.class);
        when(lessonRepository.save(lesson)).thenReturn(saved);

        Lesson result = command.update(lesson, updateRequest(), USER_ID);

        verify(lesson).update("Новое название", "Новое описание", 30, USER_ID);
        verify(lessonRepository).save(lesson);
        assertThat(result).isSameAs(saved);
    }

    // ─── patch (PATCH partial save) ──────────────────────────────────

    @Test
    void patch_presentTitleOnly_keepsOtherFieldsUntouched() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);
        lenient().when(lesson.getDescription()).thenReturn("Описание");
        lenient().when(lesson.getEstimatedMinutes()).thenReturn(45);

        LessonPatchRequest request = new LessonPatchRequest();
        request.setTitle("Сложение");

        Lesson saved = mock(Lesson.class);
        when(lessonRepository.save(lesson)).thenReturn(saved);

        Lesson result = command.patch(lesson, request, USER_ID);

        verify(lesson).updatePartial("Сложение", "Описание", 45, USER_ID);
        verify(lessonRepository).save(lesson);
        assertThat(result).isSameAs(saved);
    }

    @Test
    void patch_explicitNull_clearsField() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);

        LessonPatchRequest request = new LessonPatchRequest();
        request.setDescription(null);
        request.setEstimatedMinutes(null);

        when(lessonRepository.save(lesson)).thenReturn(mock(Lesson.class));

        command.patch(lesson, request, USER_ID);

        verify(lesson).updatePartial(null, null, null, USER_ID);
    }

    @Test
    void patch_blankTitle_throws() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);

        LessonPatchRequest request = new LessonPatchRequest();
        request.setTitle("   ");

        assertThatThrownBy(() -> command.patch(lesson, request, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("must not be blank");

        verify(lesson, never()).updatePartial(any(), any(), any(), any());
        verify(lessonRepository, never()).save(any());
    }

    @Test
    void patch_negativeEstimatedMinutes_throws() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);

        LessonPatchRequest request = new LessonPatchRequest();
        request.setEstimatedMinutes(-5);

        assertThatThrownBy(() -> command.patch(lesson, request, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("must be positive");

        verify(lessonRepository, never()).save(any());
    }

    // ─── moveToTopic ────────────────────────────────────────────────

    @Test
    void moveToTopic_validatesCodeInNewTopicAndSaves() {
        Topic topic = topic(TOPIC_ID);
        Topic newTopic = topic(NEW_TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);
        when(lessonRepository.existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(NEW_TOPIC_ID, "LES-000001", LESSON_ID))
                .thenReturn(false);

        Lesson saved = mock(Lesson.class);
        when(lessonRepository.save(lesson)).thenReturn(saved);

        Lesson result = command.moveToTopic(lesson, newTopic, USER_ID);

        verify(lessonRepository).existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(NEW_TOPIC_ID, "LES-000001", LESSON_ID);
        verify(lesson).moveToTopic(newTopic, USER_ID);
        verify(lessonRepository).save(lesson);
        assertThat(result).isSameAs(saved);
    }

    @Test
    void moveToTopic_duplicateCodeInNewTopic_throwsBeforeMutation() {
        Topic topic = topic(TOPIC_ID);
        Topic newTopic = topic(NEW_TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);
        when(lessonRepository.existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(NEW_TOPIC_ID, "LES-000001", LESSON_ID))
                .thenReturn(true);

        assertThatThrownBy(() -> command.moveToTopic(lesson, newTopic, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("already exists in topic");

        verify(lesson, never()).moveToTopic(any(), any());
        verify(lessonRepository, never()).save(any());
    }

    // ─── delete ─────────────────────────────────────────────────────

    @Test
    void delete_withoutActivities_marksDeletedAndSaves() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);
        when(activityRepository.existsByLessonIdAndIsDeletedFalse(LESSON_ID)).thenReturn(false);
        when(lessonRepository.save(lesson)).thenReturn(lesson);

        Lesson result = command.delete(lesson, USER_ID);

        verify(lesson).markDeleted(USER_ID);
        verify(lessonRepository).save(lesson);
        assertThat(result).isSameAs(lesson);
    }

    @Test
    void delete_withActiveActivities_throws409() {
        Topic topic = topic(TOPIC_ID);
        Lesson lesson = lessonWithTopic(LESSON_ID, "LES-000001", topic);
        when(activityRepository.existsByLessonIdAndIsDeletedFalse(LESSON_ID)).thenReturn(true);

        assertThatThrownBy(() -> command.delete(lesson, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active activities");

        verify(lesson, never()).markDeleted(any());
        verify(lessonRepository, never()).save(any());
    }

    // ─── reorder ────────────────────────────────────────────────────

    private Lesson lessonForReorder(Long id, int sortOrder) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getId()).thenReturn(id);
        lenient().when(lesson.getSortOrder()).thenReturn(sortOrder);
        return lesson;
    }

    private ReorderRequest request(List<Lesson> lessonsInNewOrder) {
        List<ReorderItemRequest> items = new java.util.ArrayList<>();
        for (int i = 0; i < lessonsInNewOrder.size(); i++) {
            items.add(new ReorderItemRequest(lessonsInNewOrder.get(i).getId(), i + 1));
        }
        return new ReorderRequest(items);
    }

    @Test
    void reorder_appliesTwoPhaseRenumberingAndReturnsCount() {
        Lesson l1 = lessonForReorder(1L, 1);
        Lesson l2 = lessonForReorder(2L, 2);
        Lesson l3 = lessonForReorder(3L, 3);
        when(lessonRepository.findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(TOPIC_ID))
                .thenReturn(List.of(l1, l2, l3));

        int count = command.reorder(topic(TOPIC_ID), request(List.of(l3, l1, l2)), USER_ID);

        assertThat(count).isEqualTo(3);
        verify(l1).applySortOrder(1_000_001, USER_ID);
        verify(l2).applySortOrder(1_000_002, USER_ID);
        verify(l3).applySortOrder(1_000_003, USER_ID);
        verify(l1).applySortOrder(2, USER_ID);
        verify(l2).applySortOrder(3, USER_ID);
        verify(l3).applySortOrder(1, USER_ID);
        verify(lessonRepository).saveAll(List.of(l1, l2, l3));
    }

    @Test
    void reorder_withIncompleteList_throwsAndDoesNotSave() {
        Lesson l1 = lessonForReorder(1L, 1);
        Lesson l2 = lessonForReorder(2L, 2);
        when(lessonRepository.findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(TOPIC_ID))
                .thenReturn(List.of(l1, l2));

        ReorderRequest partial = new ReorderRequest(List.of(new ReorderItemRequest(1L, 1)));

        assertThatThrownBy(() -> command.reorder(topic(TOPIC_ID), partial, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cover all items");

        verify(lessonRepository, never()).saveAll(any());
    }

    // ─── logging ────────────────────────────────────────────────────

    @Test
    void createDraft_writesLog() {
        Topic topic = topic(TOPIC_ID);
        when(topicRepository.findByIdForUpdate(TOPIC_ID)).thenReturn(Optional.of(topic));
        when(lessonCodeGenerator.generate()).thenReturn("LES-000001");
        when(lessonRepository.maxSortOrderByTopicId(TOPIC_ID)).thenReturn(0);

        Lesson saved = mock(Lesson.class);
        when(saved.getId()).thenReturn(10L);
        when(saved.getCode()).thenReturn("LES-000001");
        when(saved.getTitle()).thenReturn(null);
        when(lessonRepository.save(any(Lesson.class))).thenReturn(saved);

        Logger logger = (Logger) LoggerFactory.getLogger(LessonOperationLogger.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        command.createDraft(topic, USER_ID);

        List<String> messages = appender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
        assertThat(messages)
                .anyMatch(m -> m.contains("Lesson created successfully"))
                .anyMatch(m -> m.contains("id=10"))
                .anyMatch(m -> m.contains("code=LES-000001"));
    }
}