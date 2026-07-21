package ru.ildar.schoolpoint.dictionary.subject.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

@Entity(name = "DictionarySubjectEntity")
@Table(name = "subject", uniqueConstraints = {
    @UniqueConstraint(name = "uk_subject_name_type", columnNames = {"name", "subject_type_id"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SubjectEntity extends ContentBaseEntity {

    @NotBlank(message = "Name must not be blank")
    @Size(max = 100, message = "Name must not exceed 100 characters")
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @NotNull(message = "Subject type must not be null")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_type_id", nullable = false)
    private SubjectTypeEntity subjectType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "learning_area_id")
    private LearningAreaEntity learningArea;

    @NotNull(message = "Sort order must not be null")
    @Positive(message = "Sort order must be positive")
    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @Setter
    @Column(name = "deleted_at")
    private java.time.Instant deletedAt;

    @Column(name = "is_deleted", nullable = false)
    private Boolean isDeleted = false;

    public SubjectEntity(String name, SubjectTypeEntity subjectType, Integer sortOrder, Long createdBy) {
        this.name = name;
        this.subjectType = subjectType;
        this.sortOrder = sortOrder;
        this.isActive = true;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String name, Integer sortOrder, Long updatedBy) {
        this.name = name;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void changeSubjectType(SubjectTypeEntity subjectType, Long updatedBy) {
        this.subjectType = subjectType;
        this.updatedBy = updatedBy;
    }

    public void changeLearningArea(LearningAreaEntity learningArea, Long updatedBy) {
        this.learningArea = learningArea;
        this.updatedBy = updatedBy;
    }

    public void activate(Long userId) {
        this.isActive = true;
        this.updatedBy = userId;
    }

    public void deactivate(Long userId) {
        this.isActive = false;
        this.updatedBy = userId;
    }

    public void markDeleted(Long userId) {
        this.deletedAt = java.time.Instant.now();
        this.isDeleted = true;
        this.updatedBy = userId;
    }

    public void restore(Long userId) {
        this.deletedAt = null;
        this.isDeleted = false;
        this.updatedBy = userId;
    }

    public boolean isDeleted() {
        return Boolean.TRUE.equals(isDeleted);
    }
}
