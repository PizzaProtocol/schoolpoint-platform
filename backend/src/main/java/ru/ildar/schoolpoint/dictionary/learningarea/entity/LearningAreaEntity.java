package ru.ildar.schoolpoint.dictionary.learningarea.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

    public LearningAreaEntity(String code, String name, String nameKey,
                              String descriptionKey, String icon, String color,
                              Integer sortOrder, Long createdBy) {
        this.code = code;
        this.name = name;
        this.nameKey = nameKey;
        this.descriptionKey = descriptionKey;
        this.icon = icon;
        this.color = color;
        this.sortOrder = sortOrder;
        this.isActive = true;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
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
