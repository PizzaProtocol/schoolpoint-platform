package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;
import ru.ildar.schoolpoint.education.infrastructure.logging.HomeworkOperationLogger;

import java.util.List;

@Service
@RequiredArgsConstructor
public class HomeworkItemReorderService {

    private final HomeworkPersistenceService homeworkPersistenceService;
    private final HomeworkOperationLogger homeworkOperationLogger;

    public int reorder(Homework homework, ReorderRequest request, Long userId) {
        List<HomeworkItem> items = homeworkPersistenceService.findActiveItemsByHomeworkOrdered(homework.getId());
        ReorderSupport.apply(
                items,
                HomeworkItem::getId,
                HomeworkItem::getSortOrder,
                (item, order) -> item.applySortOrder(order, userId),
                request);
        homeworkPersistenceService.saveAllItems(items);
        homeworkOperationLogger.itemsReordered(homework.getId(), items.size());
        return items.size();
    }
}
