package ru.ildar.schoolpoint.navigation.dto;

import ru.ildar.schoolpoint.workspace.model.Workspace;

public record UpdateNavigationModuleRequest(
    String code,
    Workspace workspace,
    String parentModuleCode,
    String titleKey,
    String icon,
    Integer sortOrder,
    Boolean visible,
    Boolean active,
    String descriptionKey,
    String featureCode,
    Boolean collapsible,
    Boolean expandedByDefault
) {}
