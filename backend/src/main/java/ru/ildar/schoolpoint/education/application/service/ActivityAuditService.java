package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

/**
 * Аудит операций над {@link Activity}.
 * <p>
 * Единственное место, которое знает внутреннее устройство Audit DSL:
 * {@link ContentDetails}, {@link AuditDetails}, {@link ContentDetails.FieldChange}.
 * Командные сервисы вызывают простые методы {@code record*(...)}.
 */
@Service
@RequiredArgsConstructor
public class ActivityAuditService {

    private static final String RESOURCE_TYPE = "ACTIVITY";

    private final Audit audit;

    public void recordCreated(Activity activity, Long userId) {
        audit.record()
            .custom(AuditEventType.ACTIVITY_CREATED, RESOURCE_TYPE, String.valueOf(activity.getId()), activity.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(activity.getId()), activity.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordUpdated(Activity activity, Long userId) {
        audit.record()
            .custom(AuditEventType.ACTIVITY_UPDATED, RESOURCE_TYPE, String.valueOf(activity.getId()), activity.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(activity.getId()), activity.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordDeleted(Activity activity, Long userId) {
        audit.record()
            .custom(AuditEventType.ACTIVITY_DELETED, RESOURCE_TYPE, String.valueOf(activity.getId()), activity.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(activity.getId()), activity.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    /**
     * Аудит переупорядочивания активностей в рамках Lesson.
     */
    public void recordReordered(Lesson lesson, int count, Long userId) {
        audit.record()
            .custom(AuditEventType.ACTIVITY_UPDATED, RESOURCE_TYPE, String.valueOf(lesson.getId()), lesson.getTitle(),
                    ContentDetails.reordered(RESOURCE_TYPE, count))
            .by(userId, null, null, null)
            .commit();
    }
}