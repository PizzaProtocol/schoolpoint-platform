package ru.ildar.schoolpoint.title.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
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
    name = "student_titles",
    indexes = {
        @Index(name = "idx_student_titles_code", columnList = "code"),
        @Index(name = "idx_student_titles_active", columnList = "is_active"),
        @Index(name = "idx_student_titles_rarity", columnList = "rarity_id"),
        @Index(name = "idx_student_titles_priority", columnList = "priority")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_student_titles_code", columnNames = {"code"})
    }
)
public class TitleEntity extends BaseEntity {

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "rarity_id", nullable = false)
    private TitleRarityEntity rarity;

    @Column(nullable = false)
    private Integer priority = 0;
}
