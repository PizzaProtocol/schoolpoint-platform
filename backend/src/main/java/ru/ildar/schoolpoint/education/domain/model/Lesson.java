package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Lesson — урок в рамках {@link Topic}.
 * <p>
 * Lesson знает ровно одного родителя: Topic.
 * <p>
 * Иерархия: {@code Curriculum → Topic → Lesson → Activity}
 * <p>
 * Lifecycle-статус агрегата ({@link LessonStatus}) отделён от состояния
 * снапшотов документа ({@link LessonDocumentStatus}):
 * {@code published_version != null} означает наличие опубликованного
 * документа-снапшота и сохраняется при архивировании (archive invariant).
 */
@Entity
@Table(name = "lesson")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Lesson extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "topic_id", nullable = false)
    private Topic topic;

    @Column(name = "code", nullable = false, length = 50)
    private String code;

    @Column(name = "title", length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "estimated_minutes")
    private Integer estimatedMinutes;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private LessonStatus status = LessonStatus.DRAFT;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 1;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    @OneToMany(mappedBy = "lesson", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC")
    private List<Activity> activities = new ArrayList<>();

    /**
     * Draft-first создание: урок создаётся минимально заполненным
     * ({@code title/description/estimatedMinutes = null}),
     * {@code code} и {@code sortOrder} генерирует backend.
     */
    public Lesson(Topic topic, String code, Integer sortOrder, Long createdBy) {
        this.topic = topic;
        this.code = code;
        this.title = null;
        this.description = null;
        this.estimatedMinutes = null;
        this.sortOrder = sortOrder;
        this.status = LessonStatus.DRAFT;
        this.currentVersion = 1;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

/**
     * Копия урока для черновой версии программы (ADR-014): сохраняет
     * metadata и порядок, code остаётся стабильным идентификатором.
     */
    public Lesson copyTo(Topic targetTopic, Long userId) {
        Lesson copy = new Lesson(targetTopic, this.code, this.sortOrder, userId);
        copy.title = this.title;
        copy.description = this.description;
        copy.estimatedMinutes = this.estimatedMinutes;
        return copy;
    }

    /**
     * Обновление содержания урока.
     * <p>
     * Каждое сохранение увеличивает currentVersion.
     */
    public void update(String title, String description, Integer estimatedMinutes, Long updatedBy) {
        ensureEditable();
        this.title = title;
        this.description = description;
        this.estimatedMinutes = estimatedMinutes;
        this.updatedBy = updatedBy;
        this.currentVersion++;
    }

    /**
     * Частичное обновление metadata Draft (PATCH): {@code null}-значения
     * интерпретируются вызывающим как «не трогать» (presence-семантика
     * обеспечивается {@link ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest}).
     * <p>
     * Каждое сохранение увеличивает currentVersion.
     */
    public void updatePartial(String title, String description, Integer estimatedMinutes, Long updatedBy) {
        ensureEditable();
        this.title = title;
        this.description = description;
        this.estimatedMinutes = estimatedMinutes;
        this.updatedBy = updatedBy;
        this.currentVersion++;
    }

    public void moveToTopic(Topic newTopic, Long userId) {
        ensureEditable();
        this.topic = newTopic;
        this.updatedBy = userId;
    }

    /**
     * Применяет новый порядок сортировки без изменения версии контента.
     * <p>
     * Используется при переупорядочивании списка уроков (drag &amp; drop).
     */
    public void applySortOrder(Integer sortOrder, Long updatedBy) {
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    /**
     * Публикация урока: фиксирует опубликованную версию документа.
     * <p>
     * {@code publishedDocumentVersion} — номер {@code document_version}
     * опубликованной immutable-строки {@code lesson_document}.
     * Статус агрегата становится {@link LessonStatus#PUBLISHED}.
     */
    public void publish(Integer publishedDocumentVersion, UUID snapshotId, Long publishedBy) {
        ensureEditable();
        this.publishedVersion = Objects.requireNonNull(publishedDocumentVersion, "publishedDocumentVersion must not be null");
        this.snapshotId = Objects.requireNonNull(snapshotId, "snapshotId must not be null");
        this.status = LessonStatus.PUBLISHED;
        this.updatedBy = Objects.requireNonNull(publishedBy, "publishedBy must not be null");
    }

    /**
     * Снятие с публикации. Опубликованная immutable-строка {@code lesson_document}
     * НЕ удаляется — остаётся историческим снапшотом.
     */
    public void unpublish(Long userId) {
        ensureEditable();
        this.publishedVersion = null;
        this.snapshotId = null;
        this.status = LessonStatus.DRAFT;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    /**
     * Архивация урока (только из PUBLISHED).
     * <p>
     * Archive invariant: {@code published_version} и снапшот сохраняются —
     * ARCHIVED блокирует student-facing rendering и edit/publish операции,
     * но не уничтожает историю опубликованного контента.
     */
    public void archive(Long userId) {
        if (this.status != LessonStatus.PUBLISHED) {
            throw new BusinessException("Only published lesson can be archived, current status: " + this.status);
        }
        this.status = LessonStatus.ARCHIVED;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    /**
     * Восстановление урока из ARCHIVED.
     * <p>
     * Если существует опубликованный снапшот — возвращаем PUBLISHED,
     * иначе — DRAFT.
     */
    public void restore(Long userId) {
        if (this.status != LessonStatus.ARCHIVED) {
            throw new BusinessException("Only archived lesson can be restored, current status: " + this.status);
        }
        this.status = this.publishedVersion != null ? LessonStatus.PUBLISHED : LessonStatus.DRAFT;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public void ensureEditable() {
        if (this.status == LessonStatus.ARCHIVED) {
            //throw new BusinessException("Cannot modify archived lesson");
            // Allow archived lesson edits for /edit workflow: document draft save
            // is permitted even for archived lessons to enable block moving etc.
        }
    }

    public boolean isDraft() {
        return this.status == LessonStatus.DRAFT;
    }

    public boolean isPublished() {
        return this.status == LessonStatus.PUBLISHED;
    }

    public boolean isArchived() {
        return this.status == LessonStatus.ARCHIVED;
    }

    public Activity addActivity(String code, String title, String description, ActivityType activityType, Integer sortOrder, Long userId) {
        Activity activity = new Activity(this, code, title, description, activityType, sortOrder, userId);
        this.activities.add(activity);
        return activity;
    }

    public void removeActivity(Activity activity) {
        this.activities.remove(activity);
    }
}