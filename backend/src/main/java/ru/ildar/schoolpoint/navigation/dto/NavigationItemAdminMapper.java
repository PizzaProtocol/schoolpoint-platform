package ru.ildar.schoolpoint.navigation.dto;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;

import java.util.List;
import java.util.Objects;

@Component
public class NavigationItemAdminMapper {

    /**
     * Maps a {@link NavigationItemEntity} to its admin response DTO.
     *
     * @param item     the entity to map; must not be null
     * @param children pre-built child responses
     */
    public NavigationItemAdminResponse toResponse(NavigationItemEntity item,
                                                   List<NavigationItemAdminResponse> children) {
        Objects.requireNonNull(item, "item must not be null");
        Objects.requireNonNull(children, "children must not be null");

        NavigationTarget screenCode = item.getScreen() != null
                ? NavigationTarget.valueOf(item.getScreen().getCode())
                : null;

        return new NavigationItemAdminResponse(
                item.getId(),
                item.getCode(),
                EntityUtils.nullableId(item.getParent()),
                item.getTitleKey(),
                item.getIcon(),
                screenCode,
                item.getType(),
                item.getSortOrder(),
                item.isVisible(),
                item.isEnabled(),
                item.getDefaultState(),
                item.getWorkspace(),
                EntityUtils.nullableId(item.getModule()),
                EntityUtils.nullableId(item.getFeature()),
                children
        );
    }
}
