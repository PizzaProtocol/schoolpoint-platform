package ru.ildar.schoolpoint.navigation.dto;

import ru.ildar.schoolpoint.navigation.model.enums.NavigationDefaultState;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;
import ru.ildar.schoolpoint.workspace.model.Workspace;

/**
 * Request for updating a navigation item.
 *
 * <p>Only non-null fields are applied.
 * {@code screenCode} is required for MENU and LINK node types.
 * It must be null for GROUP and DIVIDER.
 *
 * <p>{@code parentCode} semantics:
 * <ul>
 *   <li>{@code null} — parent is not changed
 *   <li>non-blank — set parent to the item with this code
 *   <li>blank ({@code ""}) — remove parent, making this item a root node
 * </ul>
 */
public record UpdateNavigationItemRequest(
    String code,
    String parentCode,
    String titleKey,
    String icon,
    NavigationTarget screenCode,
    NavigationItemType type,
    Integer sortOrder,
    Boolean visible,
    Boolean enabled,
    NavigationDefaultState defaultState,
    Workspace workspace,
    String moduleCode,
    String featureCode
) {}
