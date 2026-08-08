package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;

import java.util.List;

/**
 * Переупорядочивание {@link Activity} в рамках {@link Lesson}.
 * <p>
 * Инкапсулирует весь алгоритм изменения порядка (двухфазное перенумерование
 * {@link ReorderSupport}) и персистентность результата. Командные сервисы
 * знают только этот класс и не видят технических деталей reorder.
 */
@Service
@RequiredArgsConstructor
public class ActivityReorderService {

    private final ActivityPersistenceService activityPersistenceService;
    private final ActivityOperationLogger activityOperationLogger;

    /**
     * Применяет новый порядок активностей в рамках Lesson.
     *
     * @return количество переупорядоченных активностей
     */
    public int reorder(Lesson lesson, ReorderRequest request, Long userId) {
        List<Activity> activities = activityPersistenceService.findActiveByLessonOrdered(lesson.getId());
        ReorderSupport.apply(
                activities,
                Activity::getId,
                Activity::getSortOrder,
                (activity, order) -> activity.applySortOrder(order, userId),
                request);
        activityPersistenceService.saveAll(activities);
        activityOperationLogger.reordered(lesson.getId(), activities.size());
        return activities.size();
    }
}