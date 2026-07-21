package ru.ildar.schoolpoint.navigation.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationStatus;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Navigation tree node returned to clients.
 *
 * <p>Backend defines both the structure and resolved metadata.
 * {@code titleKey} carries the raw i18n key for clients that resolve
 * translations themselves; {@code title} provides the already-localized
 * value for clients that prefer a pre-resolved string.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record NavigationNodeResponse(
    String code,
    NavigationItemType nodeType,
    String titleKey,
    String title,
    String icon,
    @Deprecated NavigationTarget screenCode,
    List<NavigationNodeResponse> children,
    NavigationStatus status,
    int order,
    String badge,
    Map<String, String> metadata
) {
    public NavigationNodeResponse {
        children = children == null ? Collections.emptyList() : List.copyOf(children);
        status = status == null ? NavigationStatus.ACTIVE : status;
        metadata = metadata == null ? Collections.emptyMap() : Map.copyOf(metadata);
    }
}
