package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

/**
 * Activity — элементарная единица учебного взаимодействия в рамках
 * урока ({@link Lesson}).
 * <p>
 * Activity знает ровно одного родителя: Lesson.
 * <p>
 * Иерархия: {@code Curriculum → Topic → Lesson → Activity}
 * <p>
 * Типы активностей (activityType):
 * <ul>
 *   <li>{@code QUIZ} — тест/викторина (ссылка на {@code quizId})</li>
 *   <li>{@code MEDIA} — медиа-контент (ссылка на {@code mediaId})</li>
 *   <li>{@code TASK} — задание</li>
 *   <li>{@code ASSIGNMENT} — проверочная работа</li>
 *   <li>{@code VIDEO} — видео</li>
 *   <li>{@code DOCUMENT} — документ</li>
 *   <li>{@code FLASHCARDS} — карточки</li>
 *   <li>{@code GAME} — игра</li>
 *   <li>{@code SIMULATION} — симуляция</li>
 * </ul>
 */
@Entity
@Table(name = "activity")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Activity extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Column(name = "code", nullable = false, length = 50)
    private String code;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "activity_type", nullable = false, length = 30)
    private ActivityType activityType;

    @Column(name = "quiz_id")
    private UUID quizId;

    @Column(name = "media_id")
    private Long mediaId;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    public Activity(Lesson lesson, String code, String title, String description, ActivityType activityType, Integer sortOrder, Long createdBy) {
        this.lesson = lesson;
        this.code = code;
        this.title = title;
        this.description = description;
        this.activityType = activityType;
        this.sortOrder = sortOrder;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, ActivityType activityType, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.activityType = activityType;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void setQuizId(UUID quizId) {
        this.quizId = quizId;
    }

    public void setMediaId(Long mediaId) {
        this.mediaId = mediaId;
    }

    /**
     * Применяет новый порядок сортировки.
     * <p>
     * Используется при переупорядочивании списка активностей (drag & drop).
     */
    public void applySortOrder(Integer sortOrder, Long updatedBy) {
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }
}
