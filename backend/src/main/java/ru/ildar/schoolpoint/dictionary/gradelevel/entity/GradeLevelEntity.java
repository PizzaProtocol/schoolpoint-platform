package ru.ildar.schoolpoint.dictionary.gradelevel.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

@Getter
@NoArgsConstructor
@Entity
@Table(
    name = "grade_level",
    indexes = {
        @Index(name = "idx_grade_level_code", columnList = "code"),
        @Index(name = "idx_grade_level_active", columnList = "is_active")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_grade_level_code", columnNames = "code"),
        @UniqueConstraint(name = "uk_grade_level_level", columnNames = "level")
    }
)
public class GradeLevelEntity extends BaseEntity {

    @Column(nullable = false, length = 20)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @Column(nullable = false)
    private Integer level;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    public GradeLevelEntity(String code, String name, Integer level) {
        setCode(code);
        setName(name);
        setLevel(level);
    }

    public void rename(String newName) {
        setName(newName);
    }

    public void activate() {
        this.active = true;
    }

    public void deactivate() {
        this.active = false;
    }

    private void setCode(String code) {
        if (code == null || code.isBlank()) {
            throw new IllegalArgumentException("Grade level code must not be null or blank");
        }
        this.code = code.trim();
    }

    private void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Grade level name must not be null or blank");
        }
        this.name = name.trim();
    }

    private void setLevel(Integer level) {
        if (level == null || level <= 0) {
            throw new IllegalArgumentException("Grade level must be positive");
        }
        this.level = level;
    }
}
