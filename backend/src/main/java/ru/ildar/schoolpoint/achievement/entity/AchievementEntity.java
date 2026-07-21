package ru.ildar.schoolpoint.achievement.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "achievements",
    indexes = {
        @Index(name = "idx_achievements_code", columnList = "code"),
        @Index(name = "idx_achievements_active", columnList = "is_active")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_achievements_code", columnNames = {"code"})
    }
)
public class AchievementEntity extends BaseEntity {

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "title_key", nullable = false, length = 255)
    private String titleKey;

    @Column(name = "description_key", length = 255)
    private String descriptionKey;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
