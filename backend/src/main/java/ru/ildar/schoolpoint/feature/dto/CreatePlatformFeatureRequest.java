package ru.ildar.schoolpoint.feature.dto;

import jakarta.validation.constraints.NotBlank;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Set;

public record CreatePlatformFeatureRequest(
    @NotBlank String code,
    @NotBlank String titleKey,
    String descriptionKey,
    String icon,
    String featureCategory,
    int displayOrder,
    Workspace workspace,
    String moduleCode,
    boolean active,
    boolean beta,
    boolean deprecated,
    String visibility,
    String introducedInVersion,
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
