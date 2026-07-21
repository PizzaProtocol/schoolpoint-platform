package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.navigation.entity.ScreenEntity;
import ru.ildar.schoolpoint.navigation.exception.NavigationValidationException;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;
import ru.ildar.schoolpoint.navigation.repository.ScreenRepository;
import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.feature.repository.PlatformFeatureRepository;

@Component
public class NavigationValidationService {

    private final ScreenRepository screenRepository;
    private final NavigationItemRepository itemRepository;
    private final NavigationModuleRepository moduleRepository;
    private final PlatformFeatureRepository featureRepository;

    public NavigationValidationService(ScreenRepository screenRepository,
                                        NavigationItemRepository itemRepository,
                                        NavigationModuleRepository moduleRepository,
                                        PlatformFeatureRepository featureRepository) {
        this.screenRepository = screenRepository;
        this.itemRepository = itemRepository;
        this.moduleRepository = moduleRepository;
        this.featureRepository = featureRepository;
    }

    public ScreenEntity resolveScreen(NavigationItemType type, NavigationTarget screenCode) {
        if (type.requiresScreen() && screenCode == null) {
            throw new NavigationValidationException(
                    "screen is required for nodeType " + type);
        }
        if (!type.supportsScreen() && screenCode != null) {
            throw new NavigationValidationException(
                    "screen must be null for nodeType " + type);
        }
        if (screenCode == null) return null;

        return screenRepository.findByCode(screenCode.name())
                .orElseThrow(() -> new NotFoundException("Screen not found: " + screenCode));
    }

    public NavigationItemEntity resolveParent(String parentCode) {
        if (parentCode == null) return null;
        return itemRepository.findByCode(parentCode)
                .orElseThrow(() -> new NotFoundException("Parent not found: " + parentCode));
    }

    public NavigationModuleEntity resolveModule(String moduleCode) {
        if (moduleCode == null) return null;
        return moduleRepository.findByCode(moduleCode)
                .orElseThrow(() -> new NotFoundException("Module not found: " + moduleCode));
    }

    public NavigationModuleEntity resolveParentModule(String parentModuleCode) {
        if (parentModuleCode == null) return null;
        return moduleRepository.findByCode(parentModuleCode)
                .orElseThrow(() -> new NotFoundException("Parent module not found: " + parentModuleCode));
    }

    public PlatformFeatureEntity resolveFeature(String featureCode) {
        if (featureCode == null) return null;
        return featureRepository.findByCode(featureCode)
                .orElseThrow(() -> new NotFoundException("Feature not found: " + featureCode));
    }
}
