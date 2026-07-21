package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.List;

record ApiEndpointDescription(String method, String path, String summary, String deprecated) {}

@FunctionalInterface
public interface FeatureApiProvider {
    List<ApiEndpointDescription> getEndpoints(FeatureCode featureCode);
}
