package ru.ildar.schoolpoint.context;

import ru.ildar.schoolpoint.tenant.TenantEntity;

import java.util.Objects;

public record TenantContextData(
    Long id,
    String code,
    String name
) {
    public TenantContextData {
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(code, "code must not be null");
        Objects.requireNonNull(name, "name must not be null");
    }

    public static TenantContextData from(TenantEntity entity) {
        Objects.requireNonNull(entity, "entity must not be null");
        return new TenantContextData(entity.getId(), entity.getCode(), entity.getName());
    }
}
