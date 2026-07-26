package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.UUID;

/**
 * Тема — структурная единица содержания в рамках связки предмета и уровня
 * обучения ({@link GradeSubject}). Содержит уроки ({@link Lesson}),
 * упорядоченные по sortOrder.
 */
@Entity
@Table(name = "topic", uniqueConstraints = {
    @UniqueConstraint(name = "uk_topic_grade_subject_code", columnNames = {"grade_subject_id", "code"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Topic extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "grade_subject_id", nullable = false)
    private GradeSubject gradeSubject;

    @Column(name = "code", nullable = false, length = 50)
    private String code;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 0;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    public Topic(GradeSubject gradeSubject, String code, String title, String description, Integer sortOrder, Long createdBy) {
        this.gradeSubject = gradeSubject;
        this.code = code;
        this.title = title;
        this.description = description;
        this.sortOrder = sortOrder;
        this.currentVersion = 0;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void incrementVersion() {
        this.currentVersion++;
    }

    public void publish(UUID snapshotId, Long publishedBy) {
        this.currentVersion++;
        this.publishedVersion = this.currentVersion;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }
}
