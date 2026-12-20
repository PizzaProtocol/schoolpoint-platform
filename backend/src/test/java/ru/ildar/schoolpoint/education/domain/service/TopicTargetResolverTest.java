package ru.ildar.schoolpoint.education.domain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.user.entity.UserEntity;

class TopicTargetResolverTest {

    private static final Long USER_ID = 1L;

    // ========================================================================
    // Таблица случаев из требования BE-5.2
    // ========================================================================

    @Test
    @DisplayName("KE1: topic.target=4, user.default=5 -> 4 (приоритет темы)")
    void case1_topicTargetWins() {
        Topic topic = topicWithTarget(4);
        UserEntity user = userWithDefault(5);

        int result = TopicTargetResolver.effectiveTarget(topic, user);

        assertThat(result).isEqualTo(4);
    }

    @Test
    @DisplayName("KE2: topic.target=null, user.default=6 -> 6 (fallback на пользователя)")
    void case2_userDefaultWins() {
        Topic topic = topicWithTarget(null);
        UserEntity user = userWithDefault(6);

        int result = TopicTargetResolver.effectiveTarget(topic, user);

        assertThat(result).isEqualTo(6);
    }

    @Test
    @DisplayName("KE3: topic.target=null, user.default=null -> 5 (константа fallback)")
    void case3_fallbackConstant() {
        Topic topic = topicWithTarget(null);
        UserEntity user = userWithDefault(null);

        int result = TopicTargetResolver.effectiveTarget(topic, user);

        assertThat(result).isEqualTo(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
        assertThat(result).isEqualTo(5);
    }

    @Test
    @DisplayName("KE4: topic.target=50, user.default=1 -> 50 (приоритет темы даже при большом значении)")
    void case4_topicTargetWinsLarge() {
        Topic topic = topicWithTarget(50);
        UserEntity user = userWithDefault(1);

        int result = TopicTargetResolver.effectiveTarget(topic, user);

        assertThat(result).isEqualTo(50);
    }

    // ========================================================================
    // Дополнительные граничные случаи
    // ========================================================================

    @Test
    @DisplayName("topic.target=5, user.default=null -> 5 (тема равна fallback)")
    void topicTargetEqualsFallback() {
        Topic topic = topicWithTarget(5);
        UserEntity user = userWithDefault(null);

        int result = TopicTargetResolver.effectiveTarget(topic, user);

        assertThat(result).isEqualTo(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
    }

    @Test
    @DisplayName("topic.target=null, user.default=5 -> 5 (пользователь равен fallback)")
    void userDefaultEqualsFallback() {
        Topic topic = topicWithTarget(null);
        UserEntity user = userWithDefault(5);

        int result = TopicTargetResolver.effectiveTarget(topic, user);

        assertThat(result).isEqualTo(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
    }

    @Test
    @DisplayName("CONSTANT: DEFAULT_TARGET_LESSONS равен 5")
    void defaultConstantIsFive() {
        assertThat(TopicTargetResolver.DEFAULT_TARGET_LESSONS).isEqualTo(5);
    }

    // ========================================================================
    // Тесты на null-аргументы
    // ========================================================================

    @Test
    @DisplayName("null topic -> NullPointerException с сообщением про topic")
    void nullTopicThrows() {
        UserEntity user = userWithDefault(5);

        assertThatThrownBy(() -> TopicTargetResolver.effectiveTarget(null, user))
                .isInstanceOf(NullPointerException.class)
                .hasMessageContaining("topic");
    }

    @Test
    @DisplayName("null user -> NullPointerException с сообщением про user")
    void nullUserThrows() {
        Topic topic = topicWithTarget(4);

        assertThatThrownBy(() -> TopicTargetResolver.effectiveTarget(topic, null))
                .isInstanceOf(NullPointerException.class)
                .hasMessageContaining("user");
    }

    // ========================================================================
    // Вспомогательные фабрики
    // ========================================================================

    private static Topic topicWithTarget(Integer targetLessonsCount) {
        ProgramGradeSubject pgs = Mockito.mock(ProgramGradeSubject.class);
        return new Topic(
                pgs, "TOP-001", "Тема", "Описание", 1, null,
                targetLessonsCount, VisibilityScope.PRIVATE, USER_ID);
    }

    private static UserEntity userWithDefault(Integer defaultLessonsPerTopic) {
        UserEntity user = new UserEntity();
        user.setDefaultLessonsPerTopic(defaultLessonsPerTopic);
        return user;
    }
}
