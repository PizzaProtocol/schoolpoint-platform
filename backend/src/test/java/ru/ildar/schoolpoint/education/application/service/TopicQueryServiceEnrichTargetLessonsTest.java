package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapperImpl;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Регрессия issue #23: вложенный список тем ({@code GET /programs/{programId}/subjects/{subjectId}/topics})
 * использует {@link TopicQueryService#enrichTopics} и должен возвращать {@code targetLessonsCount}.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("TopicQueryService.enrichTopics: targetLessonsCount (issue #23)")
class TopicQueryServiceEnrichTargetLessonsTest {

    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationActivityRepository activityRepository;

    private TopicQueryService service;

    @BeforeEach
    void setUp() {
        TopicMapper mapper = new TopicMapperImpl();
        service = new TopicQueryService(topicRepository, lessonRepository, activityRepository, mapper);
    }

    @Test
    void enrichTopics_mapsTargetLessonsCount() {
        SubjectEntity subject = mock(SubjectEntity.class);
        when(subject.getName()).thenReturn("Математика");
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        when(pgs.getId()).thenReturn(7L);
        when(pgs.getSubject()).thenReturn(subject);

        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(10L);
        when(topic.getProgramGradeSubject()).thenReturn(pgs);
        when(topic.getTitle()).thenReturn("Тема");
        when(topic.getTargetLessonsCount()).thenReturn(10);

        when(lessonRepository.countByTopicIdsGrouped(List.of(10L))).thenReturn(List.of());
        when(activityRepository.countByTopicIdsGrouped(List.of(10L))).thenReturn(List.of());

        List<TopicResponse> result = service.enrichTopics(List.of(topic));

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getId()).isEqualTo(10L);
        assertThat(result.get(0).getTargetLessonsCount()).isEqualTo(10);
    }
}
