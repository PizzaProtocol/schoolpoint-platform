package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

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

    @Column(name = "base_points")
    private Integer basePoints;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ExerciseStatus status;

    @Column(name = "topic_id")
    private Long topicId;

    @Column(name = "usage_count", nullable = false)
    private Integer usageCount = 0;

    @Column(name = "estimated_time_minutes")
    private Integer estimatedTimeMinutes;

    @Column(name = "school_id")
    private Long schoolId;

    @Column(name = "subject_id")
    private Long subjectId;

    @Column(name = "purpose", length = 50)
    private String purpose;

    @Column(name = "language", length = 20)
    private String language;

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility_scope", nullable = false, length = 30)
    private VisibilityScope visibilityScope = VisibilityScope.PRIVATE;

    @OneToMany(mappedBy = "exercise", fetch = FetchType.LAZY)
    @OrderBy("sortOrder ASC, createdAt ASC")
    private List<QuestionEntity> questions = new ArrayList<>();

    public Exercise(String code, String title, String description, ExerciseType exerciseType,
                    Integer basePoints, Integer estimatedTimeMinutes,
                    Long topicId, Long schoolId, Long createdBy) {
        this.code = code;
        this.title = title;
        this.description = description;
        this.exerciseType = exerciseType;
        this.basePoints = basePoints;
        this.estimatedTimeMinutes = estimatedTimeMinutes;
        this.topicId = topicId;
        this.schoolId = schoolId;
        this.status = ExerciseStatus.DRAFT;
        this.usageCount = 0;
        this.visibilityScope = VisibilityScope.PRIVATE;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, ExerciseType exerciseType,
                       Integer basePoints, Integer estimatedTimeMinutes,
                       Long topicId, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.exerciseType = exerciseType;
        this.basePoints = basePoints;
        this.estimatedTimeMinutes = estimatedTimeMinutes;
        this.topicId = topicId;
        this.updatedBy = updatedBy;
    }

    public void updateLibraryFields(Long subjectId, String purpose, String language,
                                    VisibilityScope visibilityScope) {
        this.subjectId = subjectId;
        this.purpose = purpose;
        this.language = language;
        if (visibilityScope != null) {
            this.visibilityScope = visibilityScope;
        }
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

    /**
     * Разархивация: ARCHIVED → DRAFT.
     *
     * @throws ru.ildar.schoolpoint.common.exception.BusinessException если статус не ARCHIVED
     */
    public void unarchive(Long userId) {
        if (this.status != ExerciseStatus.ARCHIVED) {
            throw new ru.ildar.schoolpoint.common.exception.BusinessException(
                    "Only archived exercises can be restored to draft");
        }
        this.status = ExerciseStatus.DRAFT;
        this.updatedBy = userId;
    }

    /**
     * Восстановление упражнения после soft-delete.
     * Переводит сущность в статус DRAFT и очищает дату удаления.
     *
     * @throws ru.ildar.schoolpoint.common.exception.BusinessException если упражнение не удалено
     */
    public void restoreDeleted(Long userId) {
        if (!isDeleted()) {
            throw new ru.ildar.schoolpoint.common.exception.BusinessException(
                    "Only deleted exercises can be restored");
        }
        this.isDeleted = false;
        this.deletedAt = null;
        this.status = ExerciseStatus.DRAFT;
        this.updatedBy = userId;
    }

    public List<QuestionEntity> getQuestions() {
        return Collections.unmodifiableList(questions);
    }
}
