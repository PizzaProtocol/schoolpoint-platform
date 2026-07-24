package ru.ildar.schoolpoint.education.application.mapper;

import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.education.domain.model.EducationSystem;

import java.util.Objects;

public class EducationSystemMapper {

    public static EducationSystem toDomain(EducationSystemEntity entity) {
        Objects.requireNonNull(entity, "entity must not be null");
        return new EducationSystem(entity.getId(), entity.getCode(), entity.getName());
    }
}
