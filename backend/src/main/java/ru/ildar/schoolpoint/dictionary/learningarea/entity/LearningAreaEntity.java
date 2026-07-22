package ru.ildar.schoolpoint.dictionary.learningarea.entity;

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
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.Objects;

@Entity(name = "DictionaryLearningAreaEntity")
@Table(name = "learning_area", uniqueConstraints = {
    @UniqueConstraint(name = "uk_learning_area_code", columnNames = "code")
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LearningAreaEntity extends ContentBaseEntity {

    @NotBlank(message = "Code must not be blank")
    @Size(max = 50, message = "Code must not exceed 50 characters")
    @Column(nullable = false, length = 50)
    private String code;

    @NotBlank(message = "Name must not be blank")
    @Size(max = 100, message = "Name must not exceed 100 characters")
    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @Column(name = "description_key", length = 255)
    private String descriptionKey;

    @Size(max = 50, message = "Icon must not exceed 50 characters")
    @Column(length = 50)
    private String icon;

    @Size(max = 20, message = "Color must not exceed 20 characters")
    @Column(length = 20)
    private String color;

    @NotNull(message = "Sort order must not be null")
    @Positive(message = "Sort order must be positive")
    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "education_system_id", nullable = false)
    private EducationSystemEntity educationSystem;

    public void assignEducationSystem(EducationSystemEntity educationSystem) {
        this.educationSystem = Objects.requireNonNull(educationSystem, "educationSystem must not be null");
    }

    public LearningAreaEntity(String code, String name, String nameKey,
                              String descriptionKey, String icon, String color,
                              Integer sortOrder, Long createdBy,
                              EducationSystemEntity educationSystem) {
        this.code = Objects.requireNonNull(code, "code must not be null");
        this.name = Objects.requireNonNull(name, "name must not be null");
        this.nameKey = Objects.requireNonNull(nameKey, "nameKey must not be null");
        this.descriptionKey = descriptionKey;
        this.icon = icon;
        this.color = color;
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.isActive = true;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = this.createdBy;
        this.educationSystem = Objects.requireNonNull(educationSystem, "educationSystem must not be null");
    }

    public void update(String name, String descriptionKey, String icon,
                       String color, Integer sortOrder, Long updatedBy) {
        this.name = name;
        this.descriptionKey = descriptionKey;
        this.icon = icon;
        this.color = color;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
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

    public void markDeleted(Long userId) {
        if (Boolean.FALSE.equals(this.isDeleted)) {
            this.deletedAt = java.time.Instant.now();
            this.isDeleted = true;
            this.updatedBy = userId;
        }
    }

    public void restore(Long userId) {
        if (Boolean.TRUE.equals(this.isDeleted)) {
            this.deletedAt = null;
            this.isDeleted = false;
            this.updatedBy = userId;
        }
    }

    public boolean isDeleted() {
        return Boolean.TRUE.equals(isDeleted);
    }
}
