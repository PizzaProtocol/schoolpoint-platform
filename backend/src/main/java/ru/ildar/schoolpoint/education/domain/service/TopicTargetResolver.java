package ru.ildar.schoolpoint.education.domain.service;

import java.util.Objects;

import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.user.entity.UserEntity;

/**
 * Разрешает эффективное (итоговое) количество уроков по теме с приоритетом:
 * <ol>
 *   <li>{@link Topic#getTargetLessonsCount()}, если не {@code null};</li>
 *   <li>иначе {@link UserEntity#getDefaultLessonsPerTopic()}, если не {@code null};</li>
 *   <li>иначе константа fallback {@link #DEFAULT_TARGET_LESSONS} ({@code 5}).</li>
 * </ol>
 * <p>
 * Чистый доменный хелпер без зависимостей от Spring/JPA. Детерминированный и легко тестируемый.
 *
 * <p><b>Контракт по {@code null}:</b> оба аргумента ({@code topic} и {@code user})
 * не должны быть {@code null}. Метод выполняет {@link Objects#requireNonNull}
 * для обоих аргументов и бросает {@link NullPointerException} с сообщением,
 * содержащим имя аргумента, если любой из них равен {@code null}.
 */
public final class TopicTargetResolver {

    /**
     * Fallback-значение, используемое, когда ни тема, ни пользователь
     * не задают явного количества уроков.
     */
    public static final int DEFAULT_TARGET_LESSONS = 5;

    private TopicTargetResolver() {
    }

    /**
     * Вычисляет эффективное target-количество уроков по теме.
     *
     * @param topic тема (не {@code null})
     * @param user  пользователь (не {@code null})
     * @return effective target: {@code topic.getTargetLessonsCount()},
     *         иначе {@code user.getDefaultLessonsPerTopic()},
     *         иначе {@link #DEFAULT_TARGET_LESSONS}
     * @throws NullPointerException если {@code topic} или {@code user} равен {@code null}
     */
    public static int effectiveTarget(Topic topic, UserEntity user) {
        Objects.requireNonNull(topic, "topic must not be null");
        Objects.requireNonNull(user, "user must not be null");

        if (topic.getTargetLessonsCount() != null) {
            return topic.getTargetLessonsCount();
        }
        if (user.getDefaultLessonsPerTopic() != null) {
            return user.getDefaultLessonsPerTopic();
        }
        return DEFAULT_TARGET_LESSONS;
    }
}
