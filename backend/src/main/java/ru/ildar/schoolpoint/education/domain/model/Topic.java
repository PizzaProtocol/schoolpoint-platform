package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.Objects;
import java.util.UUID;

/**
 * Topic — тема в рамках {@link Curriculum}.
 * <p>
 * Topic знает ровно одного родителя: Curriculum.
 * Никаких альтернативных путей (grade_subject_id, program_grade_subject_id).
 * <p>
 * Иерархия: {@code Curriculum → Topic → Lesson → Activity}
 */
@Entity
@Table(name = "topic")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Topic extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "curriculum_id", nullable = false)
    private Curriculum curriculum;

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

    public Topic(Curriculum curriculum, String code, String title, String description,
                 Integer sortOrder, Integer estimatedHours,
                 VisibilityScope visibilityScope, Long createdBy) {
        this.curriculum = Objects.requireNonNull(curriculum, "curriculum must not be null");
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
        this.visibilityScope = Objects.requireNonNull(visibilityScope, "visibilityScope must not be null");
        this.currentVersion = 1;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, Integer sortOrder,
                       Integer estimatedHours, Long updatedBy) {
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
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
        this.currentVersion++;
    }

    public void publish(UUID snapshotId, Long publishedBy) {
        if (this.status != TopicStatus.DRAFT && this.status != TopicStatus.PUBLISHED) {
            throw new BusinessException("Only DRAFT or PUBLISHED topic can be published, current status: " + this.status);
        }
        if (this.curriculum.getStatus() != CurriculumStatus.PUBLISHED) {
            throw new BusinessException("Cannot publish topic when parent curriculum is not PUBLISHED");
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
}
