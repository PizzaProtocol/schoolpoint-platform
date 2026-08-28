package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.education.domain.model.Homework;

@Service
@RequiredArgsConstructor
public class HomeworkAuditService {

    private static final String RESOURCE_TYPE = "HOMEWORK";
    private static final String ITEM_RESOURCE_TYPE = "HOMEWORK_ITEM";

    private final Audit audit;

    public void recordCreated(Homework homework, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_CREATED, RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordUpdated(Homework homework, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_UPDATED, RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordDeleted(Homework homework, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_DELETED, RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordArchived(Homework homework, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_ARCHIVED, RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordRestored(Homework homework, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_RESTORED, RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordItemAdded(Homework homework, String itemType, Long itemId, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_ITEM_ADDED, ITEM_RESOURCE_TYPE, String.valueOf(itemId), itemType,
                    ContentDetails.created(ITEM_RESOURCE_TYPE, String.valueOf(itemId), itemType))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordItemRemoved(Homework homework, Long itemId, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_ITEM_REMOVED, ITEM_RESOURCE_TYPE, String.valueOf(itemId), "HOMEWORK_ITEM",
                    ContentDetails.deleted(ITEM_RESOURCE_TYPE, String.valueOf(itemId), "HOMEWORK_ITEM"))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordItemsReordered(Homework homework, int count, Long userId) {
        audit.record()
            .custom(AuditEventType.HOMEWORK_ITEMS_REORDERED, RESOURCE_TYPE, String.valueOf(homework.getId()), homework.getTitle(),
                    ContentDetails.reordered(RESOURCE_TYPE, count))
            .by(userId, null, null, null)
            .commit();
    }
}
