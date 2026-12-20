package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;

import java.util.Objects;
import java.util.UUID;

/**
 * Topic — тема в рамках {@link ProgramGradeSubject}.
 * <p>
 * Topic знает ровно одного родителя: ProgramGradeSubject.
 * <p>
 * Иерархия: {@code ProgramGradeSubject → Topic → Lesson → Activity}
 */
@Entity
@Table(name = "topic")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Topic extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "program_grade_subject_id", nullable = false)
    private ProgramGradeSubject programGradeSubject;

    @Column(name = "code", length = 50)
    private String code;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "estimated_hours")
    private Integer estimatedHours;

    @Column(name = "target_lessons_count")
    private Integer targetLessonsCount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private TopicStatus status = TopicStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility_scope", nullable = false, length = 30)
    private VisibilityScope visibilityScope = VisibilityScope.PRIVATE;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 1;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    public Topic(ProgramGradeSubject programGradeSubject, String code, String title, String description,
                 Integer sortOrder, Integer estimatedHours,
                 Integer targetLessonsCount,
                 VisibilityScope visibilityScope, Long createdBy) {
        this.programGradeSubject = Objects.requireNonNull(programGradeSubject, "programGradeSubject must not be null");
        this.code = code;
        this.title = Objects.requireNonNull(title, "title must not be null");
        this.description = description;
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        if (sortOrder < 0) {
            throw new BusinessException("sortOrder must be non-negative");
        }
        this.estimatedHours = estimatedHours;
        if (estimatedHours != null && estimatedHours < 0) {
            throw new BusinessException("estimatedHours must be non-negative");
        }
        if (targetLessonsCount != null && (targetLessonsCount < 1 || targetLessonsCount > 50)) {
            throw new BusinessException("targetLessonsCount must be between 1 and 50");
        }
        this.targetLessonsCount = targetLessonsCount;
        this.visibilityScope = Objects.requireNonNull(visibilityScope, "visibilityScope must not be null");
        this.currentVersion = 1;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = createdBy;
    }

    /**
     * Полное обновление полей темы (PUT, full replacement).
     * <p>
     * {@code targetLessonsCount}: число 1..50 задаёт override, {@code null}
     * сбрасывает его (в колонку {@code target_lessons_count} пишется {@code NULL}).
     * Для PUT отсутствие поля в запросе также приходит сюда как {@code null}
     * и сбрасывает override.
     */
    public void update(String title, String description, Integer sortOrder,
                       Integer estimatedHours, Integer targetLessonsCount, Long updatedBy) {
        if (this.status == TopicStatus.ARCHIVED) {
            throw new BusinessException("Cannot edit archived topic");
        }
        this.title = Objects.requireNonNull(title, "title must not be null");
        this.description = description;
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        if (sortOrder < 0) {
            throw new BusinessException("sortOrder must be non-negative");
        }
        this.estimatedHours = estimatedHours;
        if (estimatedHours != null && estimatedHours < 0) {
            throw new BusinessException("estimatedHours must be non-negative");
        }
        if (targetLessonsCount != null && (targetLessonsCount < 1 || targetLessonsCount > 50)) {
            throw new BusinessException("targetLessonsCount must be between 1 and 50");
        }
        this.targetLessonsCount = targetLessonsCount;
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
        this.currentVersion++;
    }

    /**
     * Частичное обновление темы (PATCH, presence-семантика, ADR-002).
     * <p>
     * Применяются только присутствующие поля; отсутствующие сохраняют текущие
     * значения. Явный {@code null} очищает nullable-поля. Для
     * {@code targetLessonsCount}: {@code null} сбрасывает override, число 1..50
     * задаёт его. Валидация присутствующих полей выполняется до вызова метода
     * ({@code TopicValidationService#validatePatch}).
     */
    public void patch(String title, boolean titlePresent,
                      String description, boolean descriptionPresent,
                      Integer sortOrder, boolean sortOrderPresent,
                      Integer estimatedHours, boolean estimatedHoursPresent,
                      Integer targetLessonsCount, boolean targetLessonsCountPresent,
                      Long updatedBy) {
        if (this.status == TopicStatus.ARCHIVED) {
            throw new BusinessException("Cannot edit archived topic");
        }
        if (titlePresent) {
            this.title = Objects.requireNonNull(title, "title must not be null");
        }
        if (descriptionPresent) {
            this.description = description;
        }
        if (sortOrderPresent) {
            this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
            if (sortOrder < 0) {
                throw new BusinessException("sortOrder must be non-negative");
            }
        }
        if (estimatedHoursPresent) {
            this.estimatedHours = estimatedHours;
            if (estimatedHours != null && estimatedHours < 0) {
                throw new BusinessException("estimatedHours must be non-negative");
            }
        }
        if (targetLessonsCountPresent) {
            if (targetLessonsCount != null && (targetLessonsCount < 1 || targetLessonsCount > 50)) {
                throw new BusinessException("targetLessonsCount must be between 1 and 50");
            }
            this.targetLessonsCount = targetLessonsCount;
        }
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
        this.currentVersion++;
    }

    public void publish(boolean isParentActive, UUID snapshotId, Long publishedBy) {
        if (this.title == null || this.title.isBlank()) {
            throw new BusinessException("Topic title is required before publishing");
        }
        if (this.description == null || this.description.isBlank()) {
            throw new BusinessException("Topic description is required before publishing");
        }
        if (!isParentActive) {
            throw new ConflictException(
                    "Cannot publish topic when parent subject is inactive",
                    "PROGRAM_GRADE_SUBJECT_INACTIVE");
        }
        if (this.status != TopicStatus.DRAFT && this.status != TopicStatus.PUBLISHED) {
            throw new BusinessException("Only DRAFT or PUBLISHED topic can be published, current status: " + this.status);
        }
        if (this.status == TopicStatus.PUBLISHED
                && this.publishedVersion != null
                && this.currentVersion.equals(this.publishedVersion)) {
            throw new BusinessException("No changes to publish since last publication");
        }
        this.publishedVersion = this.currentVersion;
        this.snapshotId = Objects.requireNonNull(snapshotId, "snapshotId must not be null");
        this.status = TopicStatus.PUBLISHED;
        this.updatedBy = Objects.requireNonNull(publishedBy, "publishedBy must not be null");
    }

    public void archive(Long userId) {
        if (this.status != TopicStatus.PUBLISHED) {
            throw new BusinessException("Only published topic can be archived, current status: " + this.status);
        }
        this.status = TopicStatus.ARCHIVED;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public void restore(Long userId) {
        if (this.status != TopicStatus.ARCHIVED) {
            throw new BusinessException("Only archived topic can be restored, current status: " + this.status);
        }
        this.status = TopicStatus.DRAFT;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    /**
     * Применяет новый порядок сортировки без изменения версии контента.
     * <p>
     * Используется при переупорядочивании списка тем (drag & drop).
     */
    public void applySortOrder(Integer sortOrder, Long updatedBy) {
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        if (sortOrder < 0) {
            throw new BusinessException("sortOrder must be non-negative");
        }
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
    }

    public void changeVisibility(VisibilityScope newScope, Long userId) {
        Objects.requireNonNull(newScope, "visibilityScope must not be null");
        if (this.visibilityScope == newScope) {
            return;
        }
        this.visibilityScope = newScope;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    public boolean isDraft() {
        return this.status == TopicStatus.DRAFT;
    }

    public boolean isPublished() {
        return this.status == TopicStatus.PUBLISHED;
    }

    public boolean isArchived() {
        return this.status == TopicStatus.ARCHIVED;
    }

    /**
     * Устанавливает целевое количество уроков по теме.
     * <p>
     * Поле {@code targetLessonsCount} nullable — {@code null} означает отсутствие
     * явного override на уровне темы (используется fallback на пользователя/константу).
     * Положительные значения задают явное ограничение. Значения {@code <= 0} запрещены.
     *
     * @param targetLessonsCount целевое количество уроков (может быть {@code null}, иначе {@code > 0})
     * @throws BusinessException если {@code targetLessonsCount} не {@code null} и {@code <= 0}
     */
    public void setTargetLessonsCount(Integer targetLessonsCount) {
        if (targetLessonsCount != null && targetLessonsCount <= 0) {
            throw new BusinessException("targetLessonsCount must be positive");
        }
        this.targetLessonsCount = targetLessonsCount;
    }
}
