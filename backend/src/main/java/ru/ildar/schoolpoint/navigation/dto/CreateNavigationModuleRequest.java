package ru.ildar.schoolpoint.navigation.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import ru.ildar.schoolpoint.workspace.model.Workspace;

public record CreateNavigationModuleRequest(
    @NotBlank String code,
    @NotNull Workspace workspace,
    String parentModuleCode,
    @NotBlank String titleKey,
    String icon,
    int sortOrder,
    boolean visible,
    boolean active,
    String descriptionKey,
    String featureCode,
    boolean collapsible,
    boolean expandedByDefault
) {}
