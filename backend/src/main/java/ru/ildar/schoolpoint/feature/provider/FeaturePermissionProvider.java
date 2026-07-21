package ru.ildar.schoolpoint.feature.provider;

import ru.ildar.schoolpoint.feature.model.FeatureCode;

import java.util.List;

record PermissionDescription(String code, String titleKey, String descriptionKey, boolean assignable) {}

@FunctionalInterface
public interface FeaturePermissionProvider {
    List<PermissionDescription> getPermissions(FeatureCode featureCode);
}
