package ru.ildar.schoolpoint.navigation.dto;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;

import java.util.List;
import java.util.Objects;

@Component
public class NavigationModuleAdminMapper {

    /**
     * Maps a {@link NavigationModuleEntity} to its admin response DTO.
     *
     * @param module   the entity to map; must not be null
     * @param children pre-built child module responses
     */
    public NavigationModuleAdminResponse toResponse(NavigationModuleEntity module,
                                                     List<NavigationModuleAdminResponse> children) {
        Objects.requireNonNull(module, "module must not be null");
        Objects.requireNonNull(children, "children must not be null");

        return new NavigationModuleAdminResponse(
                module.getId(),
                module.getCode(),
                module.getWorkspace(),
                EntityUtils.nullableId(module.getParentModule()),
                module.getTitleKey(),
                module.getIcon(),
                module.getSortOrder(),
                module.isVisible(),
                module.isActive(),
                module.getDescriptionKey(),
                module.getFeatureCode(),
                module.isCollapsible(),
                module.isExpandedByDefault(),
                children
        );
    }
}
