package ru.ildar.schoolpoint.navigation.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

import java.util.List;

@Slf4j
@Component
public class NavigationFilterChain {

    private final List<NavigationFilter> filters;

    public NavigationFilterChain(List<NavigationFilter> filters) {
        this.filters = filters;
    }

    public boolean isAllowed(NavigationItemEntity item, NavigationContext ctx) {
        for (NavigationFilter filter : filters) {
            boolean result = filter.isAllowed(item, ctx);
            if (!result) {
                return false;
            }
        }
        return true;
    }
}
