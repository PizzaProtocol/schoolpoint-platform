package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record FeatureHelpInfo(String url, String titleKey) {}

@FunctionalInterface
public interface FeatureHelpProvider {
    Optional<FeatureHelpInfo> getHelp(FeatureCode featureCode);
}
