package ru.ildar.schoolpoint.feature.entity;

import jakarta.persistence.*;
import lombok.*;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.time.Instant;
import java.util.*;

@Entity
@Table(name = "platform_feature")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PlatformFeatureEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Column(name = "title_key", nullable = false, length = 255)
    private String titleKey;

    @Column(name = "description_key", length = 500)
    private String descriptionKey;

    @Column(length = 100)
    private String icon;

    @Column(name = "feature_category", length = 100)
    private String featureCategory;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Workspace workspace;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "module_id")
    private NavigationModuleEntity module;

    @Column(nullable = false)
    private boolean active;

    @Column(nullable = false)
    private boolean beta;

    @Column(nullable = false)
    private boolean deprecated;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String visibility = "PUBLIC";

    @Column(nullable = false)
    @Builder.Default
    private long version = 1;

    @Column(name = "introduced_in_version", length = 50)
    private String introducedInVersion;

    @Column(name = "deprecated_in_version", length = 50)
    private String deprecatedInVersion;

    @Column(length = 20)
    @Builder.Default
    private String status = "ACTIVE";

    @Column(name = "lifecycle_stage", length = 30)
    @Builder.Default
    private String lifecycleStage = "GENERAL_AVAILABILITY";

    @Column(name = "license_type", length = 50)
    private String licenseType;

    @Column(nullable = false)
    @Builder.Default
    private boolean premium = false;

    @Column(name = "enterprise_only", nullable = false)
    @Builder.Default
    private boolean enterpriseOnly = false;

    @Column(name = "feature_flag_key", length = 100)
    private String featureFlagKey;

    @Column(name = "default_enabled", nullable = false)
    @Builder.Default
    private boolean defaultEnabled = true;

    @Column(name = "documentation_url", length = 500)
    private String documentationUrl;

    @Column(name = "help_url", length = 500)
    private String helpUrl;

    @Column(name = "api_reference_url", length = 500)
    private String apiReferenceUrl;

    @Column(name = "owner_team", length = 100)
    private String ownerTeam;

    @Column(name = "owner_email", length = 255)
    private String ownerEmail;

    @Column(name = "support_group", length = 100)
    private String supportGroup;

    @Column(name = "analytics_category", length = 100)
    private String analyticsCategory;

    @Column(name = "audit_category", length = 100)
    private String auditCategory;

    @Column(name = "usage_tracking_enabled", nullable = false)
    @Builder.Default
    private boolean usageTrackingEnabled = false;

    @Column(name = "audit_enabled", nullable = false)
    @Builder.Default
    private boolean auditEnabled = false;

    @Column(name = "telemetry_enabled", nullable = false)
    @Builder.Default
    private boolean telemetryEnabled = false;

    @ElementCollection
    @CollectionTable(name = "platform_feature_tags", joinColumns = @JoinColumn(name = "feature_id"))
    @Column(name = "tag", length = 100)
    @Builder.Default
    private Set<String> tags = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "platform_feature_keywords", joinColumns = @JoinColumn(name = "feature_id"))
    @Column(name = "keyword", length = 100)
    @Builder.Default
    private Set<String> keywords = new HashSet<>();

    @Column(name = "search_weight", nullable = false)
    @Builder.Default
    private int searchWeight = 0;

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
        if (!(o instanceof PlatformFeatureEntity that)) return false;
        return id != null && Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
