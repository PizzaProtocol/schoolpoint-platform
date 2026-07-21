package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record FeatureFlagInfo(String flagKey, boolean defaultEnabled, String description) {}

@FunctionalInterface
public interface FeatureFlagProvider {
    Optional<FeatureFlagInfo> getFeatureFlag(FeatureCode featureCode);
}
