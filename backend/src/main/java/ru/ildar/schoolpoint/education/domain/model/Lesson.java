package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Lesson — урок в рамках {@link Topic}.
 * <p>
 * Lesson знает ровно одного родителя: Topic.
 * <p>
 * Иерархия: {@code Curriculum → Topic → Lesson → Activity}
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

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "estimated_minutes")
    private Integer estimatedMinutes;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 1;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    @OneToMany(mappedBy = "lesson", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC")
    private List<Activity> activities = new ArrayList<>();

    public Lesson(Topic topic, String code, String title, String description, Integer estimatedMinutes, Integer sortOrder, Long createdBy) {
        this.topic = topic;
        this.code = code;
        this.title = title;
        this.description = description;
        this.estimatedMinutes = estimatedMinutes;
        this.sortOrder = sortOrder;
        this.currentVersion = 1;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    /**
     * Обновление содержания урока.
     * <p>
     * Каждое сохранение увеличивает currentVersion.
     */
    public void update(String title, String description, Integer estimatedMinutes, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.estimatedMinutes = estimatedMinutes;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
        this.currentVersion++;
    }

    public void moveToTopic(Topic newTopic, Long userId) {
        this.topic = newTopic;
        this.updatedBy = userId;
    }

    /**
     * Применяет новый порядок сортировки без изменения версии контента.
     * <p>
     * Используется при переупорядочивании списка уроков (drag & drop).
     */
    public void applySortOrder(Integer sortOrder, Long updatedBy) {
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    /**
     * Публикация урока.
     * <p>
     * Публикация НЕ увеличивает версию: publishedVersion = currentVersion.
     */
    public void publish(UUID snapshotId, Long publishedBy) {
        this.publishedVersion = this.currentVersion;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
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
