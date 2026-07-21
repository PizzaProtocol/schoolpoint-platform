package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.List;

record IntegrationDescription(String name, String type, String documentationUrl, boolean active) {}

@FunctionalInterface
public interface FeatureIntegrationProvider {
    List<IntegrationDescription> getIntegrations(FeatureCode featureCode);
}
