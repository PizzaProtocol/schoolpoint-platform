package ru.ildar.schoolpoint.navigation.entity;

import jakarta.persistence.*;
import lombok.*;

import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationDefaultState;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Entity
@Table(name = "navigation_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NavigationItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id",
                foreignKey = @ForeignKey(name = "fk_nav_items_parent"))
    private NavigationItemEntity parent;

    @OneToMany(mappedBy = "parent", fetch = FetchType.LAZY)
    @OrderBy("sortOrder ASC")
    @Builder.Default
    private List<NavigationItemEntity> children = new ArrayList<>();

    @Column(name = "title_key", nullable = false, length = 255)
    private String titleKey;

    @Column(length = 100)
    private String icon;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "screen_id",
                foreignKey = @ForeignKey(name = "fk_nav_items_screen"))
    private ScreenEntity screen;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private NavigationItemType type;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(nullable = false)
    private boolean visible;

    @Column(nullable = false)
    private boolean enabled;

    @Enumerated(EnumType.STRING)
    @Column(name = "default_state", nullable = false, length = 20)
    private NavigationDefaultState defaultState;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "module_id",
                foreignKey = @ForeignKey(name = "fk_nav_items_module"))
    private NavigationModuleEntity module;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "feature_id",
                foreignKey = @ForeignKey(name = "fk_nav_items_feature"))
    private PlatformFeatureEntity feature;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Workspace workspace;

    @Column(name = "is_deleted", nullable = false)
    private boolean deleted;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by",
                foreignKey = @ForeignKey(name = "fk_nav_items_created_by"))
    private UserEntity createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by",
                foreignKey = @ForeignKey(name = "fk_nav_items_updated_by"))
    private UserEntity updatedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        updatedAt = Instant.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof NavigationItemEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
