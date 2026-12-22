package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("ProgramGradeSubjectAggregateService: batch lesson aggregates")
class ProgramGradeSubjectAggregateServiceTest {

    private static final Long USER_ID = 42L;

    @Mock
    private EducationTopicRepository topicRepository;

    @Mock
    private EducationLessonRepository lessonRepository;

    @Mock
    private UserRepository userRepository;

    private ProgramGradeSubjectAggregateService service;

    @BeforeEach
    void setUp() {
        service = new ProgramGradeSubjectAggregateService(
                topicRepository, lessonRepository, new ProgramTargetUserResolver(userRepository));
    }

    @Test
    @DisplayName("Missing user falls back to defaultLessonsPerTopic = 5")
    void enrich_missingUser_usesFallbackDefaultFive() {
        ProgramGradeSubjectResponse response = response(1L);
        Topic topicDefault = topic(101L, null, 1L);
        Topic topicOverride = topic(102L, 3, 1L);

        when(userRepository.findById(USER_ID)).thenReturn(Optional.empty());
        when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L)))
                .thenReturn(List.of(topicDefault, topicOverride));
        when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                .thenReturn(List.of(
                        new Object[]{101L, 2L},
                        new Object[]{102L, 1L}
                ));

        ProgramGradeSubjectResponse enriched = service.enrich(response, USER_ID);

        assertThat(enriched.getLessonsActualTotal()).isEqualTo(3);
        assertThat(enriched.getLessonsPlannedTotal()).isEqualTo(8); // 5 fallback + 3 override
    }

    @Test
    @DisplayName("Page enrichment batch-loads topics and lessons once for all subjects")
    void enrichPage_batchesAcrossSubjects() {
        ProgramGradeSubjectResponse first = response(1L);
        ProgramGradeSubjectResponse second = response(2L);
        Page<ProgramGradeSubjectResponse> page = new PageImpl<>(
                List.of(first, second), PageRequest.of(0, 20), 2);

        Topic firstTopic = topic(101L, null, 1L);
        Topic secondTopic = topic(102L, 10, 2L);

        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(new UserEntity()));
        when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L, 2L)))
                .thenReturn(List.of(firstTopic, secondTopic));
        when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                .thenReturn(List.of(
                        new Object[]{101L, 3L},
                        new Object[]{102L, 2L}
                ));

        Page<ProgramGradeSubjectResponse> enriched = service.enrichPage(page, USER_ID);

        assertThat(enriched.getTotalElements()).isEqualTo(2);
        assertThat(enriched.getContent().get(0).getLessonsActualTotal()).isEqualTo(3);
        assertThat(enriched.getContent().get(0).getLessonsPlannedTotal()).isEqualTo(5);
        assertThat(enriched.getContent().get(1).getLessonsActualTotal()).isEqualTo(2);
        assertThat(enriched.getContent().get(1).getLessonsPlannedTotal()).isEqualTo(10);

        verify(topicRepository, times(1))
                .findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(1L, 2L));
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Long>> topicIdsCaptor = ArgumentCaptor.forClass(List.class);
        verify(lessonRepository, times(1)).countByTopicIdsGrouped(topicIdsCaptor.capture());
        assertThat(topicIdsCaptor.getValue()).containsExactlyInAnyOrder(101L, 102L);
    }

    private static ProgramGradeSubjectResponse response(Long id) {
        return new ProgramGradeSubjectResponse(id, 20L, 10L, 1L, "5", 5, 3L, "Math", 1, true, 0, 0);
    }

    private static Topic topic(Long topicId, Integer targetLessonsCount, Long pgsId) {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(pgsId);
        Topic topic = mock(Topic.class);
        lenient().when(topic.getId()).thenReturn(topicId);
        lenient().when(topic.getTargetLessonsCount()).thenReturn(targetLessonsCount);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);
        return topic;
    }
}
