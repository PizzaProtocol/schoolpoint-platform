package ru.ildar.schoolpoint.navigation.dto;

import ru.ildar.schoolpoint.navigation.model.enums.NavigationDefaultState;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.Collections;
import java.util.List;

public record NavigationItemAdminResponse(
    Long id,
    String code,
    Long parentId,
    String titleKey,
    String icon,
    NavigationTarget screenCode,
    NavigationItemType type,
    int sortOrder,
    boolean visible,
    boolean enabled,
    NavigationDefaultState defaultState,
    Workspace workspace,
    Long moduleId,
    Long featureId,
    List<NavigationItemAdminResponse> children
) {
    public NavigationItemAdminResponse {
        children = children == null ? Collections.emptyList() : List.copyOf(children);
    }
}
