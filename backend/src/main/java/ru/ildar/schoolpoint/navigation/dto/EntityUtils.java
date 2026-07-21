package ru.ildar.schoolpoint.navigation.dto;

import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;

import java.util.Objects;

/**
 * Package-private helper for null-safe entity ID extraction.
 *
 * <p>Mappers call these when a relation is optional:
 * {@code EntityUtils.nullableId(item.getParent())} instead of
 * {@code item.getParent() != null ? item.getParent().getId() : null}.
 */
final class EntityUtils {

    private EntityUtils() {
    }

    static Long nullableId(NavigationItemEntity e) {
        return e != null ? e.getId() : null;
    }

    static Long nullableId(NavigationModuleEntity e) {
        return e != null ? e.getId() : null;
    }

    static Long nullableId(PlatformFeatureEntity e) {
        return e != null ? e.getId() : null;
    }
}
