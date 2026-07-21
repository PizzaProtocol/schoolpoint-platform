package ru.ildar.schoolpoint.navigation.dto;

import jakarta.validation.constraints.NotNull;

public record MoveNavigationItemRequest(
    Long parentId,
    @NotNull int sortOrder
) {}
