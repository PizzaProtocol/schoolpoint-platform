package ru.ildar.schoolpoint.feature.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.feature.dto.CreatePlatformFeatureRequest;
import ru.ildar.schoolpoint.feature.dto.PlatformFeatureAdminResponse;
import ru.ildar.schoolpoint.feature.dto.UpdatePlatformFeatureRequest;
import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.feature.mapper.PlatformFeatureMapper;
import ru.ildar.schoolpoint.feature.repository.PlatformFeatureRepository;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;

import java.util.Comparator;
import java.util.List;

@Service
public class PlatformFeatureAdminService {

    private final PlatformFeatureRepository featureRepository;
    private final PlatformFeatureMapper mapper;
    private final NavigationModuleRepository moduleRepository;
    private final Audit audit;

    public PlatformFeatureAdminService(PlatformFeatureRepository featureRepository,
                                        PlatformFeatureMapper mapper,
                                        NavigationModuleRepository moduleRepository,
                                        Audit audit) {
        this.featureRepository = featureRepository;
        this.mapper = mapper;
        this.moduleRepository = moduleRepository;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<PlatformFeatureAdminResponse> getAll() {
        return featureRepository.findAll().stream()
                .filter(f -> !f.isDeleted())
                .sorted(Comparator.comparingInt(PlatformFeatureEntity::getDisplayOrder))
                .map(mapper::toAdminResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public PlatformFeatureAdminResponse getById(Long id) {
        PlatformFeatureEntity feature = featureRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + id));
        return mapper.toAdminResponse(feature);
    }

    @Transactional
    public PlatformFeatureAdminResponse create(CreatePlatformFeatureRequest req) {
        if (featureRepository.findByCode(req.code()).isPresent()) {
            throw new IllegalArgumentException("Feature code already exists: " + req.code());
        }

        NavigationModuleEntity module = null;
        if (req.moduleCode() != null) {
            module = moduleRepository.findByCode(req.moduleCode())
                    .orElseThrow(() -> new NotFoundException("Module not found: " + req.moduleCode()));
        }

        PlatformFeatureEntity feature = PlatformFeatureEntity.builder()
                .code(req.code())
                .titleKey(req.titleKey())
                .descriptionKey(req.descriptionKey())
                .icon(req.icon())
                .featureCategory(req.featureCategory())
                .displayOrder(req.displayOrder())
                .workspace(req.workspace())
                .module(module)
                .active(req.active())
                .beta(req.beta())
                .deprecated(req.deprecated())
                .visibility(req.visibility() != null ? req.visibility() : "PUBLIC")
                .introducedInVersion(req.introducedInVersion())
                .licenseType(req.licenseType())
                .premium(req.premium())
                .enterpriseOnly(req.enterpriseOnly())
                .featureFlagKey(req.featureFlagKey())
                .defaultEnabled(req.defaultEnabled())
                .documentationUrl(req.documentationUrl())
                .helpUrl(req.helpUrl())
                .apiReferenceUrl(req.apiReferenceUrl())
                .ownerTeam(req.ownerTeam())
                .ownerEmail(req.ownerEmail())
                .supportGroup(req.supportGroup())
                .analyticsCategory(req.analyticsCategory())
                .auditCategory(req.auditCategory())
                .usageTrackingEnabled(req.usageTrackingEnabled())
                .auditEnabled(req.auditEnabled())
                .telemetryEnabled(req.telemetryEnabled())
                .tags(req.tags() != null ? req.tags() : java.util.Set.of())
                .keywords(req.keywords() != null ? req.keywords() : java.util.Set.of())
                .searchWeight(req.searchWeight())
                .build();
        featureRepository.save(feature);
        audit.record()
            .custom(AuditEventType.PLATFORM_FEATURE_CREATED, "PLATFORM_FEATURE", String.valueOf(feature.getId()), feature.getCode(),
                    ContentDetails.created("PLATFORM_FEATURE", String.valueOf(feature.getId()), feature.getCode()))
            .commit();
        return mapper.toAdminResponse(feature);
    }

    @Transactional
    public PlatformFeatureAdminResponse update(Long id, UpdatePlatformFeatureRequest req) {
        PlatformFeatureEntity feature = featureRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + id));

        if (req.code() != null) feature.setCode(req.code());
        if (req.titleKey() != null) feature.setTitleKey(req.titleKey());
        if (req.descriptionKey() != null) feature.setDescriptionKey(req.descriptionKey());
        if (req.icon() != null) feature.setIcon(req.icon());
        if (req.featureCategory() != null) feature.setFeatureCategory(req.featureCategory());
        if (req.displayOrder() != null) feature.setDisplayOrder(req.displayOrder());
        if (req.workspace() != null) feature.setWorkspace(req.workspace());
        if (req.active() != null) feature.setActive(req.active());
        if (req.beta() != null) feature.setBeta(req.beta());
        if (req.deprecated() != null) feature.setDeprecated(req.deprecated());
        if (req.visibility() != null) feature.setVisibility(req.visibility());
        if (req.introducedInVersion() != null) feature.setIntroducedInVersion(req.introducedInVersion());
        if (req.licenseType() != null) feature.setLicenseType(req.licenseType());
        if (req.premium() != null) feature.setPremium(req.premium());
        if (req.enterpriseOnly() != null) feature.setEnterpriseOnly(req.enterpriseOnly());
        if (req.featureFlagKey() != null) feature.setFeatureFlagKey(req.featureFlagKey());
        if (req.defaultEnabled() != null) feature.setDefaultEnabled(req.defaultEnabled());
        if (req.documentationUrl() != null) feature.setDocumentationUrl(req.documentationUrl());
        if (req.helpUrl() != null) feature.setHelpUrl(req.helpUrl());
        if (req.apiReferenceUrl() != null) feature.setApiReferenceUrl(req.apiReferenceUrl());
        if (req.ownerTeam() != null) feature.setOwnerTeam(req.ownerTeam());
        if (req.ownerEmail() != null) feature.setOwnerEmail(req.ownerEmail());
        if (req.supportGroup() != null) feature.setSupportGroup(req.supportGroup());
        if (req.analyticsCategory() != null) feature.setAnalyticsCategory(req.analyticsCategory());
        if (req.auditCategory() != null) feature.setAuditCategory(req.auditCategory());
        if (req.usageTrackingEnabled() != null) feature.setUsageTrackingEnabled(req.usageTrackingEnabled());
        if (req.auditEnabled() != null) feature.setAuditEnabled(req.auditEnabled());
        if (req.telemetryEnabled() != null) feature.setTelemetryEnabled(req.telemetryEnabled());
        if (req.tags() != null) feature.setTags(req.tags());
        if (req.keywords() != null) feature.setKeywords(req.keywords());
        if (req.searchWeight() != null) feature.setSearchWeight(req.searchWeight());

        if (req.moduleCode() != null && !req.moduleCode().isBlank()) {
            NavigationModuleEntity module = moduleRepository.findByCode(req.moduleCode())
                    .orElseThrow(() -> new NotFoundException("Module not found: " + req.moduleCode()));
            feature.setModule(module);
        } else if (req.moduleCode() != null && req.moduleCode().isBlank()) {
            feature.setModule(null);
        }

        feature.setVersion(feature.getVersion() + 1);
        featureRepository.save(feature);
        audit.record()
            .custom(AuditEventType.PLATFORM_FEATURE_UPDATED, "PLATFORM_FEATURE", String.valueOf(feature.getId()), feature.getCode(),
                    ContentDetails.updated("PLATFORM_FEATURE", String.valueOf(feature.getId()), feature.getCode()))
            .commit();
        return mapper.toAdminResponse(feature);
    }

    @Transactional
    public void delete(Long id) {
        PlatformFeatureEntity feature = featureRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + id));
        long linkedItems = featureRepository.countLinkedItems(id);
        if (linkedItems > 0) {
            throw new IllegalStateException(
                    "Cannot delete feature '" + feature.getCode()
                    + "': " + linkedItems + " navigation item(s) still reference it");
        }
        feature.setDeleted(true);
        featureRepository.save(feature);
    }

    @Transactional
    public void activate(Long id) {
        PlatformFeatureEntity feature = featureRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + id));
        feature.setActive(true);
        featureRepository.save(feature);
    }

    @Transactional
    public void deactivate(Long id) {
        PlatformFeatureEntity feature = featureRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + id));
        feature.setActive(false);
        featureRepository.save(feature);
    }

    @Transactional
    public void reorder(Long id, int displayOrder) {
        PlatformFeatureEntity feature = featureRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + id));
        feature.setDisplayOrder(displayOrder);
        featureRepository.save(feature);
    }
}
