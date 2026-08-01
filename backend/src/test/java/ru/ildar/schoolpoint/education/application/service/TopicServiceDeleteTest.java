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
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TopicServiceDeleteTest {

    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationCurriculumRepository curriculumRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private TopicMapper topicMapper;
    @Mock
    private Audit audit;
    @Mock
    private TopicSnapshotService topicSnapshotService;

    private TopicService service;

    private static final Long USER_ID = 1L;
    private static final Long CURRICULUM_ID = 100L;
    private static final Long TOPIC_ID = 200L;

    private Topic topic;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new TopicService(
                topicRepository, curriculumRepository, lessonRepository,
                topicMapper, audit, topicSnapshotService
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(TOPIC_ID);
        lenient().when(topic.getTitle()).thenReturn("Test Topic");
    }

    @Test
    void deleteTopicWithoutLessons() {
        when(topicRepository.findByIdAndCurriculumIdAndIsDeletedFalse(TOPIC_ID, CURRICULUM_ID))
                .thenReturn(Optional.of(topic));
        when(lessonRepository.existsByTopicIdAndIsDeletedFalse(TOPIC_ID)).thenReturn(false);
        when(topicRepository.save(topic)).thenReturn(topic);

        service.delete(CURRICULUM_ID, TOPIC_ID, USER_ID);

        verify(topic).markDeleted(USER_ID);
        verify(topicRepository).save(topic);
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
    void deleteTopicWithLessons_throws409() {
        when(topicRepository.findByIdAndCurriculumIdAndIsDeletedFalse(TOPIC_ID, CURRICULUM_ID))
                .thenReturn(Optional.of(topic));
        when(lessonRepository.existsByTopicIdAndIsDeletedFalse(TOPIC_ID)).thenReturn(true);

        assertThatThrownBy(() -> service.delete(CURRICULUM_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active lessons")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("Topic");
                    assertThat(children.getChildResource()).isEqualTo("Lesson");
                });

        verify(topicRepository, never()).save(any());
        verifyNoInteractions(audit);
    }

    @Test
    void deleteNonExistentTopic_throws404() {
        when(topicRepository.findByIdAndCurriculumIdAndIsDeletedFalse(TOPIC_ID, CURRICULUM_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(CURRICULUM_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Topic not found");

        verifyNoInteractions(audit);
    }

    @Test
    void deleteTopicWithDeletedCurriculumChain_throws404() {
        when(topicRepository.findByIdAndCurriculumIdAndIsDeletedFalse(TOPIC_ID, CURRICULUM_ID))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(CURRICULUM_ID, TOPIC_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Topic not found");

        verifyNoInteractions(audit);
    }
}
