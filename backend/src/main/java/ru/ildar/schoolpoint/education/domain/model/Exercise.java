package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

/**
 * Exercise — переиспользуемое упражнение из библиотеки.
 * <p>
 * Exercise является самостоятельной сущностью, не привязанной жёстко к одному Lesson.
 * Может использоваться в нескольких Activity/уроках через ссылку {@code Activity.exerciseId}.
 * <p>
 * Topic является учебным контекстом (метаданные), но не обязательным владельцем —
 * это позволяет переиспользовать упражнения между темами.
 */
@Entity
@Table(name = "exercise")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Exercise extends ContentBaseEntity {

    @Column(name = "code", nullable = false, length = 50, unique = true)
    private String code;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "exercise_type", nullable = false, length = 30)
    private ExerciseType exerciseType;

    @Enumerated(EnumType.STRING)
    @Column(name = "difficulty", length = 20)
    private ContentDifficulty difficulty;

    @Column(name = "base_points")
    private Integer basePoints;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ExerciseStatus status;

    @Column(name = "topic_id")
    private Long topicId;

    @Column(name = "usage_count", nullable = false)
    private Integer usageCount = 0;

    @Column(name = "content", columnDefinition = "jsonb")
    private String content;

    public Exercise(String code, String title, String description, ExerciseType exerciseType,
                    ContentDifficulty difficulty, Integer basePoints, Long topicId, Long createdBy) {
        this.code = code;
        this.title = title;
        this.description = description;
        this.exerciseType = exerciseType;
        this.difficulty = difficulty;
        this.basePoints = basePoints;
        this.topicId = topicId;
        this.status = ExerciseStatus.DRAFT;
        this.usageCount = 0;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, ExerciseType exerciseType,
                       ContentDifficulty difficulty, Integer basePoints, Long topicId, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.exerciseType = exerciseType;
        this.difficulty = difficulty;
        this.basePoints = basePoints;
        this.topicId = topicId;
        this.updatedBy = updatedBy;
    }

    public void publish(Long userId) {
        this.status = ExerciseStatus.PUBLISHED;
        this.updatedBy = userId;
    }

    public void unpublish(Long userId) {
        this.status = ExerciseStatus.DRAFT;
        this.updatedBy = userId;
    }

    public void archive(Long userId) {
        this.status = ExerciseStatus.ARCHIVED;
        this.updatedBy = userId;
    }

    public void restore(Long userId) {
        this.status = ExerciseStatus.DRAFT;
        this.updatedBy = userId;
        this.isDeleted = false;
        this.deletedAt = null;
    }

    public void incrementUsageCount() {
        this.usageCount++;
    }

    public void decrementUsageCount() {
        if (this.usageCount > 0) {
            this.usageCount--;
        }
    }

    public void setContent(String content) {
        this.content = content;
    }
}
