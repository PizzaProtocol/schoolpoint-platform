package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record AuditCategoryDescription(String code, String titleKey) {}

@FunctionalInterface
public interface FeatureAuditProvider {
    Optional<AuditCategoryDescription> getAuditCategory(FeatureCode featureCode);
}
