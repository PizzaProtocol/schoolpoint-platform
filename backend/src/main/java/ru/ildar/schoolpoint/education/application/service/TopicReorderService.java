package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.TopicOperationLogger;

import java.util.List;

/**
 * Переупорядочивание {@link Topic} в рамках {@code ProgramGradeSubject}.
 * <p>
 * Инкапсулирует весь алгоритм изменения порядка (двухфазное перенумерование
 * {@link ReorderSupport}) и персистентность результата. Командные сервисы
 * знают только этот класс и не видят технических деталей reorder.
 */
@Service
@RequiredArgsConstructor
public class TopicReorderService {

    private final TopicPersistenceService topicPersistenceService;
    private final TopicOperationLogger topicOperationLogger;

    /**
     * Применяет новый порядок тем в рамках предмета.
     *
     * @return количество переупорядоченных тем
     */
    public int reorder(Long subjectId, ReorderRequest request, Long userId) {
        List<Topic> topics = topicPersistenceService.findActiveByProgramGradeSubjectOrdered(subjectId);
        ReorderSupport.apply(topics, Topic::getId, Topic::getSortOrder,
                (t, order) -> t.applySortOrder(order, userId), request);
        topicPersistenceService.saveAll(topics);
        topicOperationLogger.reordered(subjectId, topics.size());
        return topics.size();
    }
}