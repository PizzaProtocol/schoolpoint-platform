package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.HomeworkUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.logging.HomeworkOperationLogger;

@Service
@RequiredArgsConstructor
public class HomeworkCommandService {

    private final HomeworkValidationService homeworkValidationService;
    private final HomeworkFactory homeworkFactory;
    private final HomeworkPersistenceService homeworkPersistenceService;
    private final HomeworkItemReorderService homeworkItemReorderService;
    private final HomeworkOperationLogger homeworkOperationLogger;

    public Homework create(Lesson lesson, Long userId) {
        homeworkValidationService.validateCreate(lesson);

        Homework homework = homeworkFactory.create(lesson, userId);

        Homework saved = homeworkPersistenceService.save(homework);
        homeworkOperationLogger.created(saved);
        return saved;
    }

    public Homework update(Homework homework, HomeworkUpdateRequest request, Long userId) {
        homework.update(request.getTitle(), request.getDescription(), userId);

        Homework saved = homeworkPersistenceService.save(homework);
        homeworkOperationLogger.updated(saved);
        return saved;
    }

    public Homework delete(Homework homework, Long userId) {
        homeworkValidationService.validateDelete(homework);

        homework.markDeleted(userId);
        Homework saved = homeworkPersistenceService.save(homework);
        homeworkOperationLogger.deleted(saved);
        return saved;
    }

    public Homework archive(Homework homework, Long userId) {
        homeworkValidationService.validateArchive(homework);

        homework.archive(userId);
        Homework saved = homeworkPersistenceService.save(homework);
        homeworkOperationLogger.archived(saved);
        return saved;
    }

    public Homework restore(Homework homework, Long userId) {
        homework.restore(userId);

        Homework saved = homeworkPersistenceService.save(homework);
        homeworkOperationLogger.restored(saved);
        return saved;
    }

    public HomeworkItem addItem(Homework homework, HomeworkItemCreateRequest request, Long userId) {
        homework.ensureEditable();

        homeworkValidationService.validateAddItem(homework, request);

        int nextSortOrder = homeworkPersistenceService.maxSortOrderByHomeworkId(homework.getId()) + 10;

        HomeworkItem item = homeworkFactory.createItem(homework, request, nextSortOrder, userId);

        HomeworkItem saved = homeworkPersistenceService.saveItem(item);
        homeworkOperationLogger.itemAdded(homework.getId(), request.getType(), saved.getId());
        return saved;
    }

    public void removeItem(Homework homework, Long itemId, Long userId) {
        homework.ensureEditable();

        HomeworkItem item = homeworkPersistenceService.findItemByIdAndHomeworkIdAndNotDeleted(itemId, homework.getId())
                .orElseThrow(() -> new ru.ildar.schoolpoint.common.exception.NotFoundException("HomeworkItem not found: " + itemId));

        item.markDeleted(userId);
        homeworkPersistenceService.saveItem(item);
        homeworkOperationLogger.itemRemoved(homework.getId(), itemId);
    }

    public int reorderItems(Homework homework, ReorderRequest request, Long userId) {
        homework.ensureEditable();
        return homeworkItemReorderService.reorder(homework, request, userId);
    }
}
