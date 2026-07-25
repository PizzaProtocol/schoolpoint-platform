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
 * Урок — единица учебного занятия в рамках темы ({@link Topic}).
 * Содержит активности ({@link Activity}) — quiz, media, task, assignment.
 * Поддерживает версионирование и публикацию.
 */
@Entity
@Table(name = "lesson", uniqueConstraints = {
    @UniqueConstraint(name = "uk_lesson_topic_code", columnNames = {"topic_id", "code"})
})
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
    private Integer currentVersion = 0;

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
        this.currentVersion = 0;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, Integer estimatedMinutes, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.estimatedMinutes = estimatedMinutes;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void moveToTopic(Topic newTopic, Long userId) {
        this.topic = newTopic;
        this.updatedBy = userId;
    }

    public void incrementVersion() {
        this.currentVersion++;
    }

    public void publish(Integer version, UUID snapshotId, Long publishedBy) {
        this.publishedVersion = version;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }

    public Activity addActivity(String code, String title, String description, String activityType, Integer sortOrder, Long userId) {
        Activity activity = new Activity(this, code, title, description, activityType, sortOrder, userId);
        this.activities.add(activity);
        return activity;
    }

    public void removeActivity(Activity activity) {
        this.activities.remove(activity);
    }
}
