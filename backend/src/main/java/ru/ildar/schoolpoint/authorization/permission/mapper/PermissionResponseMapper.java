package ru.ildar.schoolpoint.authorization.permission.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;

import java.util.Collection;
import java.util.List;
import java.util.Objects;

/**
 * Maps {@link PermissionEntity} to {@link PermissionResponse}.
 *
 * <p>Mapper performs a direct transformation from the persistence model
 * to the API model without additional enrichment.
 */
@Component
public class PermissionResponseMapper {

    public PermissionResponse toResponse(PermissionEntity entity) {
        Objects.requireNonNull(entity, "entity must not be null");
        return mapToResponse(entity);
    }

    public List<PermissionResponse> toResponseList(Collection<PermissionEntity> entities) {
        Objects.requireNonNull(entities, "entities must not be null");
        if (entities.isEmpty()) {
            return List.of();
        }

        return entities.stream()
                .map(this::mapToResponse)
                .toList();
    }

    private PermissionResponse mapToResponse(PermissionEntity entity) {
        Objects.requireNonNull(entity.getCategory(), "category must not be null");
        Objects.requireNonNull(entity.getDomain(), "domain must not be null");

        return new PermissionResponse(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                entity.getShortDescription(),
                entity.getLongDescription(),
                entity.getCategory().getCode(),
                entity.getDomain().getCode(),
                entity.isAssignable(),
                entity.isActive(),
                entity.isDeprecated(),
                entity.getReplacementPermissionCode()
        );
    }
}
