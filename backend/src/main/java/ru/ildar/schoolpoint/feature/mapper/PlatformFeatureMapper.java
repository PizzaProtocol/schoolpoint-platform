package ru.ildar.schoolpoint.feature.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.feature.dto.PlatformFeatureAdminResponse;
import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;

@Component
public class PlatformFeatureMapper {

    public PlatformFeatureAdminResponse toAdminResponse(PlatformFeatureEntity feature) {
        return new PlatformFeatureAdminResponse(
                feature.getId(),
                feature.getCode(),
                feature.getTitleKey(),
                feature.getDescriptionKey(),
                feature.getIcon(),
                feature.getFeatureCategory(),
                feature.getDisplayOrder(),
                feature.getWorkspace(),
                feature.getModule() != null ? feature.getModule().getId() : null,
                feature.isActive(),
                feature.isBeta(),
                feature.isDeprecated(),
                feature.getVisibility(),
                feature.getVersion(),
                feature.getIntroducedInVersion(),
                feature.getDeprecatedInVersion(),
                feature.getStatus(),
                feature.getLifecycleStage(),
                feature.getLicenseType(),
                feature.isPremium(),
                feature.isEnterpriseOnly(),
                feature.getFeatureFlagKey(),
                feature.isDefaultEnabled(),
                feature.getDocumentationUrl(),
                feature.getHelpUrl(),
                feature.getApiReferenceUrl(),
                feature.getOwnerTeam(),
                feature.getOwnerEmail(),
                feature.getSupportGroup(),
                feature.getAnalyticsCategory(),
                feature.getAuditCategory(),
                feature.isUsageTrackingEnabled(),
                feature.isAuditEnabled(),
                feature.isTelemetryEnabled(),
                feature.getTags(),
                feature.getKeywords(),
                feature.getSearchWeight()
        );
    }
}
