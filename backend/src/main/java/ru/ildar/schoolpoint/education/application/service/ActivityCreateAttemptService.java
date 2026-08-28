package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

/**
 * Одна попытка создания {@link Activity} в отдельной транзакции.
 * <p>
 * Каждый вызов {@link #createAttempt} выполняется в физически отдельной
 * database transaction ({@code REQUIRES_NEW}), что гарантирует:
 * <ul>
 *   <li>Полный rollback при {@code DataIntegrityViolationException}.</li>
 *   <li>Новый persistence context для каждой попытки.</li>
 *   <li>Новая managed {@link Lesson} и новый объект {@link Activity}.</li>
 * </ul>
 * <p>
 * {@link Lesson} загружается <b>внутри</b> транзакции попытки по
 * {@code resolvedLessonId} — в персистентный контекст попытки не передаётся
 * никакой entity из внешнего контекста.
 * <p>
 * Оркестрация retry лежит на вызывающем слое ({@link ActivityService}).
 */
@Service
@RequiredArgsConstructor
public class ActivityCreateAttemptService {

    private static final Logger log = LoggerFactory.getLogger(ActivityCreateAttemptService.class);

    private final ActivityValidationService activityValidationService;
    private final ActivityFactory activityFactory;
    private final ActivityPersistenceService activityPersistenceService;
    private final EducationLessonRepository lessonRepository;

    /**
     * Одна транзакционная попытка создания Activity.
     * <p>
     * Внутри {@code REQUIRES_NEW}: загружает Lesson, вычисляет sortOrder
     * ({@code MAX(sort_order) + 1} по всем записям, включая soft-deleted),
     * создаёт новый объект Activity и сохраняет. При ошибке транзакция
     * полностью откатывается — вызывающий слой запускает новую попытку.
     *
     * @param resolvedLessonId ID разрешённого (draft) урока
     * @param request          DTO создания
     * @param userId           ID пользователя
     * @return сохранённая Activity
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Activity createAttempt(Long resolvedLessonId, ActivityCreateRequest request, Long userId) {
        activityValidationService.validateCreate(request);

        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(resolvedLessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + resolvedLessonId));

        Integer nextSortOrder = resolveSortOrder(request, resolvedLessonId);

        log.debug("lesson={} nextSortOrder={}", resolvedLessonId, nextSortOrder);

        Activity activity = activityFactory.create(lesson, request.withSortOrder(nextSortOrder), userId);

        return activityPersistenceService.save(activity);
    }

    private Integer resolveSortOrder(ActivityCreateRequest request, Long lessonId) {
        if (request.getSortOrder() != null) {
            return request.getSortOrder();
        }
        Integer maxSortOrder = activityPersistenceService.findMaxSortOrderByLessonId(lessonId);
        log.debug("lesson={} maxSortOrder={} nextSortOrder={}", lessonId, maxSortOrder, maxSortOrder + 1);
        return maxSortOrder + 1;
    }
}