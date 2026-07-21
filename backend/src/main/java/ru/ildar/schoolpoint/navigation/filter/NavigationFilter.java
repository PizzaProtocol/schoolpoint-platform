package ru.ildar.schoolpoint.navigation.filter;

import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

@FunctionalInterface
public interface NavigationFilter {
    boolean isAllowed(NavigationItemEntity item, NavigationContext ctx);
}
