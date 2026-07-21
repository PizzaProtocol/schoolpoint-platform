package ru.ildar.schoolpoint.navigation.dto;

import jakarta.validation.constraints.NotBlank;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationDefaultState;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;
import ru.ildar.schoolpoint.workspace.model.Workspace;

/**
 * Request for creating a navigation item.
 *
 * <p>{@code screenCode} is required for MENU and LINK node types.
 * It must be null for GROUP and DIVIDER.
 */
public record CreateNavigationItemRequest(
    @NotBlank String code,
    String parentCode,
    @NotBlank String titleKey,
    String icon,
    NavigationTarget screenCode,
    NavigationItemType type,
    int sortOrder,
    boolean visible,
    boolean enabled,
    NavigationDefaultState defaultState,
    Workspace workspace,
    String moduleCode,
    String featureCode
) {}
