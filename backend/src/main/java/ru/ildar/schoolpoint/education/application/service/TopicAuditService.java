package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails.FieldChange;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.List;

/**
 * Аудит операций над {@link Topic}.
 * <p>
 * Единственное место, которое знает внутреннее устройство Audit DSL:
 * {@link ContentDetails}, {@link AuditDetails}, {@link ContentDetails.FieldChange}.
 * Командные сервисы вызывают простые методы {@code record*(...)}.
 */
@Service
@RequiredArgsConstructor
public class TopicAuditService {

    private static final String RESOURCE_TYPE = "TOPIC";

    private final Audit audit;

    public void recordCreated(Topic topic, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_CREATED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordUpdated(Topic topic, Long userId, Integer oldTargetLessonsCount, Integer newTargetLessonsCount) {
        List<FieldChange> changes = List.of(
                new FieldChange("targetLessonsCount", oldTargetLessonsCount, newTargetLessonsCount)
        );
        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(), changes))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordDeleted(Topic topic, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_DELETED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordPublished(Topic topic, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_PUBLISHED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordArchived(Topic topic, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_ARCHIVED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordRestored(Topic topic, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_RESTORED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.restored(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    public void recordVisibilityChanged(Topic topic, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_VISIBILITY_CHANGED, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    /**
     * Аудит дублирования: событие содержит идентификатор оригинала,
     * идентификатор и код копии.
     */
    public void recordDuplicated(Topic source, Topic copy, Long userId) {
        List<ContentDetails.FieldChange> changes = List.of(
                new ContentDetails.FieldChange("sourceId", null, String.valueOf(source.getId())),
                new ContentDetails.FieldChange("code", null, copy.getCode())
        );
        audit.record()
            .custom(AuditEventType.TOPIC_DUPLICATED, RESOURCE_TYPE, String.valueOf(copy.getId()), copy.getTitle(),
                    ContentDetails.of(RESOURCE_TYPE, String.valueOf(copy.getId()), copy.getTitle(),
                            "DUPLICATED", changes, null))
            .by(userId, null, null, null)
            .commit();
    }

    /**
     * Аудит переупорядочивания тем в рамках ProgramGradeSubject.
     */
    public void recordReordered(ProgramGradeSubject subject, int count, Long userId) {
        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, RESOURCE_TYPE, String.valueOf(subject.getId()),
                    subject.getSubject().getName(),
                    ContentDetails.reordered(RESOURCE_TYPE, count))
            .by(userId, null, null, null)
            .commit();
    }
}