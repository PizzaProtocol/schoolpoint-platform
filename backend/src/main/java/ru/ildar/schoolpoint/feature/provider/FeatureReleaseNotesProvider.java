package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.Optional;

record FeatureReleaseNotes(String version, String url, String summary) {}

@FunctionalInterface
public interface FeatureReleaseNotesProvider {
    Optional<FeatureReleaseNotes> getReleaseNotes(FeatureCode featureCode);
}
