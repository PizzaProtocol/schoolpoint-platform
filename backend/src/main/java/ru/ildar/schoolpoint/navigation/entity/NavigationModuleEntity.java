package ru.ildar.schoolpoint.navigation.entity;

import jakarta.persistence.*;
import lombok.*;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Entity
@Table(name = "navigation_module")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NavigationModuleEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Workspace workspace;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id",
                foreignKey = @ForeignKey(name = "fk_nav_module_parent"))
    private NavigationModuleEntity parentModule;

    @OneToMany(mappedBy = "parentModule", fetch = FetchType.LAZY)
    @OrderBy("sortOrder ASC")
    @Builder.Default
    private List<NavigationModuleEntity> children = new ArrayList<>();

    @Column(name = "title_key", nullable = false, length = 255)
    private String titleKey;

    @Column(length = 100)
    private String icon;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(nullable = false)
    private boolean visible;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "description_key", length = 255)
    private String descriptionKey;

    @Column(name = "feature_code", length = 100)
    private String featureCode;

    @Column(nullable = false)
    @Builder.Default
    private boolean collapsible = true;

    @Column(name = "expanded_by_default", nullable = false)
    @Builder.Default
    private boolean expandedByDefault = true;

    @Column(name = "is_deleted", nullable = false)
    private boolean deleted;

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
        if (!(o instanceof NavigationModuleEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
