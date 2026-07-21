package ru.ildar.schoolpoint.title.entity;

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
    name = "title_rarities",
    indexes = {
        @Index(name = "idx_title_rarities_code", columnList = "code"),
        @Index(name = "idx_title_rarities_active", columnList = "is_active"),
        @Index(name = "idx_title_rarities_priority", columnList = "priority")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_title_rarities_code", columnNames = {"code"})
    }
)
public class TitleRarityEntity extends BaseEntity {

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(length = 50)
    private String color;

    @Column(nullable = false)
    private Integer priority = 0;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
