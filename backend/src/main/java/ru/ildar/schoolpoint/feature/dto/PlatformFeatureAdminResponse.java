package ru.ildar.schoolpoint.feature.dto;

import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Set;

public record PlatformFeatureAdminResponse(
    Long id,
    String code,
    String titleKey,
    String descriptionKey,
    String icon,
    String featureCategory,
    int displayOrder,
    Workspace workspace,
    Long moduleId,
    boolean active,
    boolean beta,
    boolean deprecated,
    String visibility,
    long version,
    String introducedInVersion,
    String deprecatedInVersion,
    String status,
    String lifecycleStage,
    String licenseType,
    boolean premium,
    boolean enterpriseOnly,
    String featureFlagKey,
    boolean defaultEnabled,
    String documentationUrl,
    String helpUrl,
    String apiReferenceUrl,
    String ownerTeam,
    String ownerEmail,
    String supportGroup,
    String analyticsCategory,
    String auditCategory,
    boolean usageTrackingEnabled,
    boolean auditEnabled,
    boolean telemetryEnabled,
    Set<String> tags,
    Set<String> keywords,
    int searchWeight
) {}
