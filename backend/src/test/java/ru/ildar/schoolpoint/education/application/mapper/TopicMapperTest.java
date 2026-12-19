package ru.ildar.schoolpoint.education.application.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@JsonTest
class TopicMapperTest {

    @Autowired
    private ObjectMapper objectMapper;

    private final TopicMapper mapper = new TopicMapperImpl();

    @Test
    void mapsAllTopicFieldsIncludingTargetLessonsCount() {
        Instant createdAt = Instant.parse("2026-01-01T10:00:00Z");
        Instant updatedAt = Instant.parse("2026-01-02T10:00:00Z");
        UUID snapshotId = UUID.randomUUID();

        SubjectEntity subject = mock(SubjectEntity.class);
        when(subject.getName()).thenReturn("Математика");

        ProgramGradeSubject programGradeSubject = mock(ProgramGradeSubject.class);
        when(programGradeSubject.getId()).thenReturn(7L);
        when(programGradeSubject.getSubject()).thenReturn(subject);

        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(10L);
        when(topic.getProgramGradeSubject()).thenReturn(programGradeSubject);
        when(topic.getCode()).thenReturn("TOP-0001");
        when(topic.getTitle()).thenReturn("Натуральные числа");
        when(topic.getDescription()).thenReturn("Описание темы");
        when(topic.getSortOrder()).thenReturn(3);
        when(topic.getEstimatedHours()).thenReturn(10);
        when(topic.getTargetLessonsCount()).thenReturn(12);
        when(topic.getStatus()).thenReturn(TopicStatus.PUBLISHED);
        when(topic.getVisibilityScope()).thenReturn(VisibilityScope.SCHOOL);
        when(topic.getCurrentVersion()).thenReturn(4);
        when(topic.getPublishedVersion()).thenReturn(4);
        when(topic.getSnapshotId()).thenReturn(snapshotId);
        when(topic.getCreatedAt()).thenReturn(createdAt);
        when(topic.getUpdatedAt()).thenReturn(updatedAt);

        TopicResponse response = mapper.toResponse(topic);

        assertThat(response.getId()).isEqualTo(10L);
        assertThat(response.getProgramGradeSubjectId()).isEqualTo(7L);
        assertThat(response.getSubjectName()).isEqualTo("Математика");
        assertThat(response.getCode()).isEqualTo("TOP-0001");
        assertThat(response.getTitle()).isEqualTo("Натуральные числа");
        assertThat(response.getDescription()).isEqualTo("Описание темы");
        assertThat(response.getSortOrder()).isEqualTo(3);
        assertThat(response.getEstimatedHours()).isEqualTo(10);
        assertThat(response.getTargetLessonsCount()).isEqualTo(12);
        assertThat(response.getStatus()).isEqualTo(TopicStatus.PUBLISHED);
        assertThat(response.getVisibilityScope()).isEqualTo(VisibilityScope.SCHOOL);
        assertThat(response.getCurrentVersion()).isEqualTo(4);
        assertThat(response.getPublishedVersion()).isEqualTo(4);
        assertThat(response.getSnapshotId()).isEqualTo(snapshotId);
        assertThat(response.getCreatedAt()).isEqualTo(createdAt);
        assertThat(response.getUpdatedAt()).isEqualTo(updatedAt);

        // Aggregated and deprecated fields are not part of the entity mapping.
        assertThat(response.getLessonCount()).isNull();
        assertThat(response.getActivityCount()).isNull();
        assertThat(response.getCurriculumId()).isNull();
        assertThat(response.getCurriculumTitle()).isNull();
    }

    @Test
    void serializesTargetLessonsCountNullExplicitly() throws Exception {
        TopicResponse response = new TopicResponse();
        response.setId(10L);
        // Явно устанавливаем соседние NON_NULL-поля в null, чтобы зафиксировать
        // инвариант: NON_NULL на полях не протекает на targetLessonsCount.
        response.setCurriculumId(null);
        response.setCurriculumTitle(null);
        response.setTargetLessonsCount(null);

        // Используем реальный Spring-ObjectMapper, а не new ObjectMapper(),
        // чтобы тест отражал прод-конфигурацию Jackson.
        String json = objectMapper.writeValueAsString(response);

        // Соседние NON_NULL-поля отсутствуют в JSON.
        assertThat(json).doesNotContain("\"curriculumId\"");
        assertThat(json).doesNotContain("\"curriculumTitle\"");
        // targetLessonsCount сериализуется явно, даже когда null.
        assertThat(json).contains("\"targetLessonsCount\":null");
    }

    @Test
    void serializesTargetLessonsCountValueExplicitly() throws Exception {
        TopicResponse response = new TopicResponse();
        response.setId(10L);
        // curriculumId/curriculumTitle по умолчанию null; фиксируем, что их NON_NULL
        // не заставляет пропускать targetLessonsCount.
        response.setCurriculumId(null);
        response.setCurriculumTitle(null);
        response.setTargetLessonsCount(4);

        String json = objectMapper.writeValueAsString(response);

        assertThat(json).doesNotContain("\"curriculumId\"");
        assertThat(json).doesNotContain("\"curriculumTitle\"");
        assertThat(json).contains("\"targetLessonsCount\":4");
    }

    @Test
    void mapsTargetLessonsCountValueFour() {
        ProgramGradeSubject programGradeSubject = mock(ProgramGradeSubject.class);
        when(programGradeSubject.getSubject()).thenReturn(mock(SubjectEntity.class));

        Topic topic = mock(Topic.class);
        when(topic.getProgramGradeSubject()).thenReturn(programGradeSubject);
        when(topic.getTargetLessonsCount()).thenReturn(4);

        TopicResponse response = mapper.toResponse(topic);

        assertThat(response.getTargetLessonsCount()).isEqualTo(4);
    }

    @Test
    void keepsTargetLessonsCountNullWhenNotSet() {
        ProgramGradeSubject programGradeSubject = mock(ProgramGradeSubject.class);
        when(programGradeSubject.getSubject()).thenReturn(mock(SubjectEntity.class));

        Topic topic = mock(Topic.class);
        when(topic.getProgramGradeSubject()).thenReturn(programGradeSubject);
        when(topic.getTargetLessonsCount()).thenReturn(null);

        TopicResponse response = mapper.toResponse(topic);

        assertThat(response.getTargetLessonsCount()).isNull();
    }
}
