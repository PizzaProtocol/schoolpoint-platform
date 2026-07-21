package ru.ildar.schoolpoint.navigation.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.ScreenEntity;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;
import ru.ildar.schoolpoint.navigation.repository.ScreenPermissionRepository;
import ru.ildar.schoolpoint.navigation.repository.ScreenRepository;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class NavigationIntegrityValidator {

    private static final Logger log = LoggerFactory.getLogger(NavigationIntegrityValidator.class);

    private final NavigationItemRepository itemRepository;
    private final ScreenRepository screenRepository;
    private final ScreenPermissionRepository screenPermissionRepository;

    public NavigationIntegrityValidator(NavigationItemRepository itemRepository,
                                         ScreenRepository screenRepository,
                                         ScreenPermissionRepository screenPermissionRepository) {
        this.itemRepository = itemRepository;
        this.screenRepository = screenRepository;
        this.screenPermissionRepository = screenPermissionRepository;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional(readOnly = true)
    public void validate() {
        List<NavigationItemEntity> activeItems = itemRepository.findAllWithScreen().stream()
                .filter(item -> !item.isDeleted())
                .toList();

        List<ScreenEntity> allScreens = screenRepository.findAll();

        Set<Long> screenIdsWithAnyPerm = screenPermissionRepository.findAllScreenIdsWithAnyPermission();

        Map<Long, Long> screenUsageCount = activeItems.stream()
                .filter(i -> i.getScreen() != null)
                .collect(Collectors.groupingBy(
                        i -> i.getScreen().getId(),
                        Collectors.counting()
                ));

        // ===== Check 1: each visible item with screen must have at least one assigned permission =====
        for (NavigationItemEntity item : activeItems) {
            if (item.getScreen() != null && item.isVisible()) {
                if (!screenIdsWithAnyPerm.contains(item.getScreen().getId())) {
                    throw new IllegalStateException(
                            "NavigationItem '" + item.getCode() + "' references screen '"
                                    + item.getScreen().getCode()
                                    + "', but the screen has no assigned permissions.");
                }
            }
        }

        // ===== Check 2: each non-system Screen is used by at least one NavigationItem =====
        for (ScreenEntity screen : allScreens) {
            if (screen.isSystem()) continue;
            long usage = screenUsageCount.getOrDefault(screen.getId(), 0L);
            if (usage == 0) {
                log.warn("Screen '{}' is not used by any NavigationItem.", screen.getCode());
            }
        }

        // ===== Check 3: each NavigationItem with screen must have a type that supports screens =====
        for (NavigationItemEntity item : activeItems) {
            if (item.getScreen() != null && !item.getType().supportsScreen()) {
                throw new IllegalStateException(
                        "NavigationItem '" + item.getCode() + "' has screen reference but type="
                                + item.getType() + ". Only types that support screens can reference them.");
            }
        }

        log.info("Navigation integrity validation passed. " +
                        "Navigation items: {}, Screens: {}, Screens with permissions: {}",
                activeItems.size(),
                allScreens.size(),
                screenIdsWithAnyPerm.size());
    }
}
