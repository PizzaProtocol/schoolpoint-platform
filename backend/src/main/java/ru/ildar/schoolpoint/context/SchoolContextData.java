package ru.ildar.schoolpoint.context;

import ru.ildar.schoolpoint.school.SchoolEntity;

import java.util.Objects;
import java.util.UUID;

public record SchoolContextData(
    Long id,
    String name,
    UUID organizationId,
    Long educationSystemId
) {
    public SchoolContextData {
        Objects.requireNonNull(id, "id must not be null");
    }

    public static SchoolContextData from(SchoolEntity entity) {
        Objects.requireNonNull(entity, "entity must not be null");
        return new SchoolContextData(
            entity.getId(),
            entity.getName(),
            entity.getOrganization() != null ? entity.getOrganization().getId() : null,
            entity.getEducationSystem() != null ? entity.getEducationSystem().getId() : null
        );
    }
}
