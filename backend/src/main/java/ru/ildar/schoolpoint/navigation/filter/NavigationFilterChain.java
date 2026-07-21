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
        log.info("[NAV_DEBUG] ----------------------------------------------------");
        log.info("[NAV_DEBUG] FILTER CHAIN: processing item={} (id={})", item.getCode(), item.getId());
        for (NavigationFilter filter : filters) {
            String filterName = filter.getClass().getSimpleName();
            log.info("[NAV_DEBUG]   Running filter: Item={} Filter={}", item.getCode(), filterName);
            boolean result = filter.isAllowed(item, ctx);
            log.info("[NAV_DEBUG]   Result: Item={} {}={}", item.getCode(), filterName, result);
            if (!result) {
                log.info("[NAV_DEBUG]   ITEM {} rejected by {} - BLOCKED", item.getCode(), filterName);
                log.info("[NAV_DEBUG] ----------------------------------------------------");
                return false;
            }
        }
        log.info("[NAV_DEBUG]   ITEM {} PASSED ALL FILTERS", item.getCode());
        log.info("[NAV_DEBUG] ----------------------------------------------------");
        return true;
    }
}
