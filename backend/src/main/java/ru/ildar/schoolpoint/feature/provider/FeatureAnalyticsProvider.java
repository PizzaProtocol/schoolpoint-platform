package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record AnalyticsCategoryDescription(String code, String titleKey) {}

@FunctionalInterface
public interface FeatureAnalyticsProvider {
    Optional<AnalyticsCategoryDescription> getAnalyticsCategory(FeatureCode featureCode);
}
