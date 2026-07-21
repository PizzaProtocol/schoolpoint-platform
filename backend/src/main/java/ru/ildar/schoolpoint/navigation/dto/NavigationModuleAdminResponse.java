package ru.ildar.schoolpoint.navigation.dto;

import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Collections;
import java.util.List;

public record NavigationModuleAdminResponse(
    Long id,
    String code,
    Workspace workspace,
    Long parentModuleId,
    String titleKey,
    String icon,
    int sortOrder,
    boolean visible,
    boolean active,
    String descriptionKey,
    String featureCode,
    boolean collapsible,
    boolean expandedByDefault,
    List<NavigationModuleAdminResponse> children
) {
    public NavigationModuleAdminResponse {
        children = children == null ? Collections.emptyList() : List.copyOf(children);
    }
}
