package ru.ildar.schoolpoint.navigation.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

@Slf4j
@Component
@Order(10)
public class VisibilityFilter implements NavigationFilter {

    @Override
    public boolean isAllowed(NavigationItemEntity item, NavigationContext ctx) {
        boolean visible = item.isVisible();
        log.info("[NAV_DEBUG] VisibilityFilter: item={} visible={} result={}", item.getCode(), visible, visible);
        if (!visible) {
            log.info("[NAV_DEBUG] VisibilityFilter: item={} REJECTED because visible={}", item.getCode(), visible);
        }
        return visible;
    }
}
