package ru.ildar.schoolpoint.navigation.filter;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

@Component
@Order(10)
public class VisibilityFilter implements NavigationFilter {

    @Override
    public boolean isAllowed(NavigationItemEntity item, NavigationContext ctx) {
        return item.isVisible();
    }
}
