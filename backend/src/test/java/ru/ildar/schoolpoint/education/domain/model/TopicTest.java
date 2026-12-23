package ru.ildar.schoolpoint.education.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Unit-тесты доменной валидации {@link Topic#update(String, String, Integer, Integer, Integer, Long)}.
 * Покрывает граничные значения поля {@code targetLessonsCount}:
 * > 50, = 50, null (сброс override) и <= 0.
 */
@DisplayName("Topic: доменная валидация targetLessonsCount в update()")
class TopicTest {

    private static final Long USER_ID = 1L;

    private Topic newTopic() {
        var programGradeSubject = mock(ProgramGradeSubject.class);
        var topic = new Topic(
                programGradeSubject,
                "TOP-0001",
                "Натуральные числа",
                "Описание темы",
                3,
                10,
                null,
                VisibilityScope.SCHOOL,
                USER_ID
        );
        return topic;
    }

    @Test
    @DisplayName("targetLessonsCount > 50 (51) выбрасывает BusinessException")
    void update_rejectsTargetLessonsCountGreaterThan50() {
        var topic = newTopic();

        assertThatThrownBy(() -> topic.update(
                "Новое название",
                "Новое описание",
                3,
                5,
                51,
                USER_ID
        ))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("targetLessonsCount must be between 1 and 50");
    }

    @Test
    @DisplayName("targetLessonsCount = 50 принимается (верхняя граница включительно)")
    void update_acceptsTargetLessonsCountEquals50() {
        var topic = newTopic();

        topic.update("Название", "Описание", 3, 5, 50, USER_ID);

        assertThat(topic.getTargetLessonsCount()).isEqualTo(50);
    }

    @Test
    @DisplayName("targetLessonsCount = 1 принимается (нижняя граница включительно)")
    void update_acceptsTargetLessonsCountEquals1() {
        var topic = newTopic();

        topic.update("Название", "Описание", 3, 5, 1, USER_ID);

        assertThat(topic.getTargetLessonsCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("targetLessonsCount = null сбрасывает override (устанавливается null)")
    void update_acceptsNullTargetLessonsCountResetsOverride() {
        var topic = newTopic();
        topic.update("Название", "Описание", 3, 5, 12, USER_ID);
        assertThat(topic.getTargetLessonsCount()).isEqualTo(12);

        topic.update("Название", "Описание", 3, 5, null, USER_ID);

        assertThat(topic.getTargetLessonsCount()).isNull();
    }

    @Test
    @DisplayName("targetLessonsCount = 0 выбрасывает BusinessException (<= 0)")
    void update_rejectsTargetLessonsCountEquals0() {
        var topic = newTopic();

        assertThatThrownBy(() -> topic.update(
                "Название",
                "Описание",
                3,
                5,
                0,
                USER_ID
        ))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("targetLessonsCount must be between 1 and 50");
    }

    @Test
    @DisplayName("targetLessonsCount < 0 (например, -5) выбрасывает BusinessException (<= 0)")
    void update_rejectsTargetLessonsCountNegative() {
        var topic = newTopic();

        assertThatThrownBy(() -> topic.update(
                "Название",
                "Описание",
                3,
                5,
                -5,
                USER_ID
        ))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("targetLessonsCount must be between 1 and 50");
    }
}
