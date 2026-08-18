package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Аудит операций над {@link Lesson}.
 * <p>
 * Единственное место, которое знает внутреннее устройство Audit DSL:
 * {@link ContentDetails}, {@link AuditDetails}, {@link ContentDetails.FieldChange}.
 * Командные сервисы вызывают простые методы {@code record*(...)}.
 */
@Service
@RequiredArgsConstructor
public class LessonAuditService {

    private static final String RESOURCE_TYPE = "LESSON";

    private final Audit audit;

    /**
     * Читаемое имя для аудита: title, либо сгенерированный code
     * (у Draft-first урока title может отсутствовать).
     */
    private static String entityName(Lesson lesson) {
        String title = lesson.getTitle();
        return title != null && !title.isBlank() ? title : lesson.getCode();
    }

    public void recordCreated(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_CREATED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordUpdated(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_UPDATED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordMoved(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_UPDATED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordDeleted(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_DELETED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    /**
     * Аудит переупорядочивания уроков в рамках Topic.
     */
    public void recordReordered(Topic topic, int count, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_UPDATED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.reordered(RESOURCE_TYPE, count))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordDraftSaved(Lesson lesson, Integer documentVersion, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_DRAFT_SAVED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                            java.util.List.of(new ContentDetails.FieldChange("documentVersion", null, documentVersion))))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordPublished(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_PUBLISHED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordUnpublished(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_UNPUBLISHED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordArchived(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_ARCHIVED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordRestored(Lesson lesson, Long userId) {
        audit.record()
            .custom(AuditEventType.LESSON_RESTORED, RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(lesson.getId()), entityName(lesson)))
            .by(userId, null, null, null)
            .commit();
    }
}