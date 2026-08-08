package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.LessonOperationLogger;

import java.util.List;

/**
 * Переупорядочивание {@link Lesson} в рамках {@link Topic}.
 * <p>
 * Инкапсулирует весь алгоритм изменения порядка (двухфазное перенумерование
 * {@link ReorderSupport}) и персистентность результата. Командные сервисы
 * знают только этот класс и не видят технических деталей reorder.
 */
@Service
@RequiredArgsConstructor
public class LessonReorderService {

    private final LessonPersistenceService lessonPersistenceService;
    private final LessonOperationLogger lessonOperationLogger;

    /**
     * Применяет новый порядок уроков в рамках Topic.
     *
     * @return количество переупорядоченных уроков
     */
    public int reorder(Topic topic, ReorderRequest request, Long userId) {
        List<Lesson> lessons = lessonPersistenceService.findActiveByTopicOrdered(topic.getId());
        ReorderSupport.apply(
                lessons,
                Lesson::getId,
                Lesson::getSortOrder,
                (lesson, order) -> lesson.applySortOrder(order, userId),
                request);
        lessonPersistenceService.saveAll(lessons);
        lessonOperationLogger.reordered(topic.getId(), lessons.size());
        return lessons.size();
    }
}