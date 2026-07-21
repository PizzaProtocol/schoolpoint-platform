package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record FeatureMetrics(
    boolean usageTrackingEnabled,
    boolean auditEnabled,
    boolean telemetryEnabled
) {}

@FunctionalInterface
public interface FeatureMetricsProvider {
    Optional<FeatureMetrics> getMetrics(FeatureCode featureCode);
}
