package ru.ildar.schoolpoint.navigation.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

import java.util.Map;
import java.util.Set;

@Slf4j
@Component
@Order(20)
public class ScreenPermissionFilter implements NavigationFilter {

    @Override
    public boolean isAllowed(NavigationItemEntity item, NavigationContext ctx) {
        if (item.getScreen() == null) {
            log.info("[NAV_DEBUG] ScreenPermissionFilter: Item={} has no screen, allowing", item.getCode());
            return true;
        }

        Map<String, Set<String>> screenPermissions = ctx.getScreenPermissions();
        Set<String> effectivePermissions = ctx.getEffectivePermissionCodes();

        String screenCode = item.getScreen().getCode();
        log.info("[NAV_DEBUG] ScreenPermissionFilter checking item={} screen={}", item.getCode(), screenCode);

        Set<String> required = screenPermissions.get(screenCode);
        if (required == null) {
            log.error("[NAV_DEBUG] Screen={} No permission mapping found - will throw IllegalStateException", screenCode);
            throw new IllegalStateException(
                    "Screen '" + screenCode
                            + "' has no VIEW-permission mapping. "
                            + "Every screen must have at least one VIEW-permission.");
        }

        boolean result = effectivePermissions.containsAll(required);

        log.info("[NAV_DEBUG] ScreenPermissionFilter:");
        log.info("[NAV_DEBUG]   Item={}", item.getCode());
        log.info("[NAV_DEBUG]   Screen={}", screenCode);
        log.info("[NAV_DEBUG]   Required={}", required);
        log.info("[NAV_DEBUG]   Effective={}", effectivePermissions);
        log.info("[NAV_DEBUG]   containsAll={}", result);

        return result;
    }
}
