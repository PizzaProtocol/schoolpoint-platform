package ru.ildar.schoolpoint.dictionary.educationsystem.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.Locale;
import java.util.Objects;

/**
 * Reference entity representing an education system (e.g. Russia, IB, Cambridge).
 * <p>
 * Serves as a root dictionary for the Education Systems module. All reference
 * data within a system (learning areas, subject types, subjects, grade scales,
 * etc.) is linked to this entity via {@code education_system_id}.
 * <p>
 * The {@code code} is immutable and stored in UPPERCASE ({@link Locale#ROOT}).
 * Only {@code name}, {@code description}, and {@code isActive} may be changed
 * after creation.
 */
@Entity(name = "EducationSystemEntity")
@Table(name = "education_system")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class EducationSystemEntity extends ContentBaseEntity {

    @NotBlank
    @Size(max = 50)
    @Column(nullable = false, length = 50, unique = true)
    private String code;

    @NotBlank
    @Size(max = 100)
    @Column(nullable = false, length = 100)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    public EducationSystemEntity(String code, String name, String description, Long createdBy) {
        this.code = Objects.requireNonNull(code, "code must not be null").toUpperCase(Locale.ROOT);
        this.name = Objects.requireNonNull(name, "name must not be null");
        this.description = description;
        this.isActive = true;
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = this.createdBy;
    }

    public void update(String name, String description, Long updatedBy) {
        boolean changed = false;
        if (name != null && !Objects.equals(this.name, name)) {
            this.name = name;
            changed = true;
        }
        if (!Objects.equals(this.description, description)) {
            this.description = description;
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
