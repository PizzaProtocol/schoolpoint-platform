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
            return true;
        }

        Map<String, Set<String>> screenPermissions = ctx.getScreenPermissions();
        Set<String> effectivePermissions = ctx.getEffectivePermissionCodes();

        String screenCode = item.getScreen().getCode();

        Set<String> required = screenPermissions.get(screenCode);
        if (required == null) {
            throw new IllegalStateException(
                    "Screen '" + screenCode
                            + "' has no VIEW-permission mapping. "
                            + "Every screen must have at least one VIEW-permission.");
        }

        return effectivePermissions.containsAll(required);
    }
}
