package ru.ildar.schoolpoint.education.application.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Сервис расчёта агрегатов уроков ({@code planned} / {@code actual})
 * для списка предметов {@link ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject}.
 * <p>
 * Для каждого предмета вычисляет:
 * <ul>
 *   <li>{@code planned} — сумма целевого количества уроков по всем не удалённым темам.
 *       Если у темы задан {@code targetLessonsCount} — используется он,
 *       иначе — {@link #defaultLessonsPerTopic} (или пользовательский default при расчёте с user).</li>
 *   <li>{@code actual} — количество фактических уроков, привязанных к не удалённым темам.</li>
 * </ul>
 * <p>
 * Выполняет не более одного запроса тем и одного запроса счётчиков уроков (без N+1).
 */
@Service
public class AggregateCalculationService {

    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;

    /**
     * Целевое количество уроков по умолчанию для тем без override.
     * Передаётся через конструктор; в Spring значения по умолчанию берётся из
     * {@link TopicTargetResolver#DEFAULT_TARGET_LESSONS}.
     */
    private final int defaultLessonsPerTopic;

    public AggregateCalculationService(
            EducationTopicRepository topicRepository,
            EducationLessonRepository lessonRepository,
            @Value("${schoolpoint.education.default-lessons-per-topic:"
                    + TopicTargetResolver.DEFAULT_TARGET_LESSONS + "}")
            int defaultLessonsPerTopic
    ) {
        this.topicRepository = topicRepository;
        this.lessonRepository = lessonRepository;
        this.defaultLessonsPerTopic = defaultLessonsPerTopic;
    }

    /**
     * Вычисляет агрегаты уроков для списка предметов с использованием
     * сконфигурированного {@link #defaultLessonsPerTopic}.
     *
     * @param subjectIds идентификаторы предметов
     * @return карта subjectId → {@link SubjectAggregate}
     */
    public Map<Long, SubjectAggregate> calculate(List<Long> subjectIds) {
        return calculateInternal(subjectIds, null);
    }

    /**
     * Вычисляет агрегаты уроков для списка предметов с учётом пользовательских
     * настроек целевого количества уроков ({@link TopicTargetResolver#effectiveTarget}).
     *
     * @param subjectIds идентификаторы предметов
     * @param user       текущий пользователь (не {@code null})
     * @return карта subjectId → {@link SubjectAggregate}
     */
    public Map<Long, SubjectAggregate> calculate(List<Long> subjectIds, UserEntity user) {
        Objects.requireNonNull(user, "user must not be null");
        return calculateInternal(subjectIds, user);
    }

    private Map<Long, SubjectAggregate> calculateInternal(List<Long> subjectIds, UserEntity user) {
        if (subjectIds == null || subjectIds.isEmpty()) {
            return Collections.emptyMap();
        }

        List<Topic> topics = topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(subjectIds);

        Map<Long, List<Topic>> topicsBySubject = topics.stream()
                .collect(Collectors.groupingBy(t -> t.getProgramGradeSubject().getId()));

        // Запрос тем возвращает уникальные строки Topic (PK таблицы topic) и подтягивает
        // ManyToOne programGradeSubject через @EntityGraph без размножения строк,
        // поэтому дубли topicId невозможны и distinct не требуется.
        List<Long> topicIds = topics.stream()
                .map(Topic::getId)
                .toList();

        Map<Long, Long> lessonCounts = loadLessonCounts(topicIds);

        Map<Long, SubjectAggregate> result = new HashMap<>();
        for (Long subjectId : subjectIds) {
            List<Topic> subjectTopics = topicsBySubject.getOrDefault(subjectId, Collections.emptyList());
            result.put(subjectId, aggregate(subjectTopics, lessonCounts, user));
        }

        return result;
    }

    /**
     * Загружает счётчики уроков по переданным темам одним запросом.
     *
     * @param topicIds идентификаторы тем
     * @return карта topicId → количество активных уроков; пустая карта для пустого входа
     */
    public Map<Long, Long> loadLessonCounts(List<Long> topicIds) {
        if (topicIds == null || topicIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return toLessonCountMap(topicIds);
    }

    /**
     * Считает агрегаты уроков по уже загруженным темам и счётчикам уроков.
     *
     * @param topics       список тем (не {@code null})
     * @param lessonCounts карта topicId → количество уроков (не {@code null})
     * @param user         текущий пользователь; если {@code null}, используется
     *                     сконфигурированный {@link #defaultLessonsPerTopic}
     * @return агрегат {@code planned} / {@code actual}
     */
    public SubjectAggregate aggregate(List<Topic> topics, Map<Long, Long> lessonCounts, UserEntity user) {
        Objects.requireNonNull(topics, "topics must not be null");
        Objects.requireNonNull(lessonCounts, "lessonCounts must not be null");

        long planned = topics.stream()
                .mapToLong(t -> resolveTarget(t, user))
                .sum();

        long actual = topics.stream()
                .mapToLong(t -> lessonCounts.getOrDefault(t.getId(), 0L))
                .sum();

        return new SubjectAggregate(
                Math.toIntExact(planned),
                Math.toIntExact(actual)
        );
    }

    private int resolveTarget(Topic topic, UserEntity user) {
        if (user != null) {
            return TopicTargetResolver.effectiveTarget(topic, user);
        }
        Integer override = topic.getTargetLessonsCount();
        return override != null ? override : defaultLessonsPerTopic;
    }

    private Map<Long, Long> toLessonCountMap(List<Long> topicIds) {
        // countByTopicIdsGrouped возвращает строки Object[2]:
        // row[0] — topicId (Number), row[1] — количество уроков в теме (Number).
        return lessonRepository.countByTopicIdsGrouped(topicIds).stream()
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> ((Number) row[1]).longValue(),
                        Long::sum));
    }

    /**
     * Результат расчёта агрегатов уроков по одному предмету.
     *
     * @param planned плановое количество уроков по предмету (сумма целевых значений тем)
     * @param actual  фактическое количество уроков по предмету (сумма уроков тем)
     */
    public record SubjectAggregate(int planned, int actual) {
    }
}
