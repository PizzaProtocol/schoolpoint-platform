package ru.ildar.schoolpoint.feature.dto;

import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Set;

public record UpdatePlatformFeatureRequest(
    String code,
    String titleKey,
    String descriptionKey,
    String icon,
    String featureCategory,
    Integer displayOrder,
    Workspace workspace,
    String moduleCode,
    Boolean active,
    Boolean beta,
    Boolean deprecated,
    String visibility,
    String introducedInVersion,
    String licenseType,
    Boolean premium,
    Boolean enterpriseOnly,
    String featureFlagKey,
    Boolean defaultEnabled,
    String documentationUrl,
    String helpUrl,
    String apiReferenceUrl,
    String ownerTeam,
    String ownerEmail,
    String supportGroup,
    String analyticsCategory,
    String auditCategory,
    Boolean usageTrackingEnabled,
    Boolean auditEnabled,
    Boolean telemetryEnabled,
    Set<String> tags,
    Set<String> keywords,
    Integer searchWeight
) {}
