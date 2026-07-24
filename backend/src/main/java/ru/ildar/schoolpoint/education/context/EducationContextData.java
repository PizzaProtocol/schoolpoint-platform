package ru.ildar.schoolpoint.education.context;

import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.Objects;

public record EducationContextData(
    Long id,
    String code,
    String name
) {
    public EducationContextData {
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(code, "code must not be null");
        Objects.requireNonNull(name, "name must not be null");
    }

    public static EducationContextData from(EducationSystemEntity entity) {
        Objects.requireNonNull(entity, "entity must not be null");
        return new EducationContextData(entity.getId(), entity.getCode(), entity.getName());
    }
}
