package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record FeatureDocumentation(String url, String summary, String format) {}

@FunctionalInterface
public interface FeatureDocumentationProvider {
    Optional<FeatureDocumentation> getDocumentation(FeatureCode featureCode);
}
