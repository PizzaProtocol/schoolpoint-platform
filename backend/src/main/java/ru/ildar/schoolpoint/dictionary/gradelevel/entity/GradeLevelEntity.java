package ru.ildar.schoolpoint.dictionary.gradelevel.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.Objects;

@Entity(name = "GradeLevelEntity")
@Table(name = "grade_level", indexes = {
    @Index(name = "idx_grade_level_education_system", columnList = "education_system_id"),
    @Index(name = "idx_grade_level_system_active_sort", columnList = "education_system_id, is_deleted, sort_order, name")
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GradeLevelEntity extends ContentBaseEntity {

    @NotBlank
    @Size(max = 20)
    @Column(nullable = false, length = 20)
    private String code;

    @NotBlank
    @Size(max = 200)
    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "level")
    private Integer level;

    @Column(columnDefinition = "TEXT")
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "education_system_id", nullable = false)
    private EducationSystemEntity educationSystem;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    public GradeLevelEntity(String code, String name, String description,
                            EducationSystemEntity educationSystem, Integer sortOrder, Long createdBy) {
        this.code = Objects.requireNonNull(code, "code must not be null").trim();
        this.name = Objects.requireNonNull(name, "name must not be null").trim();
        this.description = description;
        this.educationSystem = Objects.requireNonNull(educationSystem, "educationSystem must not be null");
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.isActive = true;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = this.createdBy;
    }

    public void update(String name, String description, Integer sortOrder, Long updatedBy) {
        boolean changed = false;
        if (name != null && !Objects.equals(this.name, name.trim())) {
            this.name = name.trim();
            changed = true;
        }
        if (!Objects.equals(this.description, description)) {
            this.description = description;
            changed = true;
        }
        if (sortOrder != null && !Objects.equals(this.sortOrder, sortOrder)) {
            this.sortOrder = sortOrder;
            changed = true;
        }
        if (changed) {
            this.updatedBy = updatedBy;
        }
    }

    public void activate(Long userId) {
        if (Boolean.FALSE.equals(this.isActive)) {
            this.isActive = true;
            this.updatedBy = userId;
        }
    }

    public void deactivate(Long userId) {
        if (Boolean.TRUE.equals(this.isActive)) {
            this.isActive = false;
            this.updatedBy = userId;
        }
    }
}
