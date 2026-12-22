package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Batch-обогащение {@link ProgramGradeSubjectResponse} агрегатами
 * {@code lessonsActualTotal} / {@code lessonsPlannedTotal}.
 * <p>
 * Для всех переданных назначений тем выполняется не более одного запроса тем
 * и одного запроса агрегированных счётчиков уроков (без N+1).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramGradeSubjectAggregateService {

    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final ProgramTargetUserResolver programTargetUserResolver;

    public Page<ProgramGradeSubjectResponse> enrichPage(
            Page<ProgramGradeSubjectResponse> page,
            Long userId
    ) {
        List<ProgramGradeSubjectResponse> enriched =
                enrich(new ArrayList<>(page.getContent()), userId);
        return new PageImpl<>(enriched, page.getPageable(), page.getTotalElements());
    }

    /**
     * Обогащает одно назначение агрегатами уроков.
     * <p>
     * Переиспользует batch-метод {@link #enrich(List, Long)} для списка из одного
     * элемента, поэтому логика расчёта не дублируется (Вариант А из задачи 5).
     *
     * @param response ответ одного {@link ProgramGradeSubject} (не {@code null})
     * @param userId   идентификатор текущего пользователя
     * @return тот же экземпляр {@code response} с заполненными {@code lessonsActualTotal} /
     *         {@code lessonsPlannedTotal}, или {@code null} если {@code response == null}
     */
    public ProgramGradeSubjectResponse enrich(ProgramGradeSubjectResponse response, Long userId) {
        if (response == null) {
            return null;
        }
        // enrich(List, Long) не изменяет структуру списка (не добавляет/не удаляет
        // элементы), только мутирует поля его элементов, поэтому List.of(response)
        // безопасен без обёртки в ArrayList.
        return enrich(List.of(response), userId).stream()
                .findFirst()
                .orElseThrow(() -> new IllegalStateException(
                        "enrich must return exactly one element for a single-element input"));
    }

    /**
     * Batch-обогащает список ответов агрегатами уроков.
     * <p>
     * Сохраняет размер и порядок входного списка: каждый элемент {@code responses}
     * получает заполненные поля {@code lessonsActualTotal} / {@code lessonsPlannedTotal}.
     * Список не модифицируется структурно (не добавляются и не удаляются элементы),
     * только мутирует поля переданных DTO-объектов.
     * <p>
     * null-элементы в {@code responses} не допускаются.
     * <p>
     * Выполняет не более одного запроса тем и одного запроса счётчиков уроков
     * (без N+1).
     */
    public List<ProgramGradeSubjectResponse> enrich(
            List<ProgramGradeSubjectResponse> responses,
            Long userId
    ) {
        // Пользователь резолвится до early-return, чтобы сохранить фиксированный
        // SQL-контракт ProgramService.getSubjects для пустого списка предметов
        // (program + subjects + user; topic/lesson запросы не выполняются).
        UserEntity user = resolveUser(userId);
        if (responses.isEmpty()) {
            return responses;
        }
        // null-элементы не допускаются: response.getId() привел бы к NPE.
        responses.forEach(Objects::requireNonNull);

        List<Long> subjectIds = responses.stream()
                .map(ProgramGradeSubjectResponse::getId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (subjectIds.isEmpty()) {
            return responses;
        }

        List<Topic> topics = topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(subjectIds);
        Map<Long, List<Topic>> topicsBySubject = topics.stream()
                .collect(Collectors.groupingBy(t -> t.getProgramGradeSubject().getId()));

        List<Long> topicIds = topics.stream()
                .map(Topic::getId)
                .distinct()
                .toList();
        Map<Long, Long> lessonCounts = topicIds.isEmpty() ? Map.of() : toLessonCountMap(topicIds);

        for (ProgramGradeSubjectResponse response : responses) {
            List<Topic> subjectTopics = topicsBySubject.getOrDefault(response.getId(), List.of());
            long actual = subjectTopics.stream()
                    .mapToLong(t -> lessonCounts.getOrDefault(t.getId(), 0L))
                    .sum();
            long planned = subjectTopics.stream()
                    .mapToLong(t -> TopicTargetResolver.effectiveTarget(t, user))
                    .sum();
            response.setLessonsActualTotal((int) actual);
            response.setLessonsPlannedTotal((int) planned);
        }
        return responses;
    }

    private Map<Long, Long> toLessonCountMap(List<Long> topicIds) {
        // countByTopicIdsGrouped возвращает строки Object[2]:
        // row[0] — topicId (Long), row[1] — количество уроков в теме (Long).
        return lessonRepository.countByTopicIdsGrouped(topicIds).stream()
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> ((Number) row[1]).longValue(),
                        Long::sum));
    }

    private UserEntity resolveUser(Long userId) {
        return programTargetUserResolver.resolve(userId);
    }
}
