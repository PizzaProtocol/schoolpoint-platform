package ru.ildar.schoolpoint.dictionary.gradelevel.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelEducationSystemRef;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

import java.util.List;

@Mapper(componentModel = "spring")
public interface GradeLevelMapper {

    @Mapping(target = "educationSystem", source = "educationSystem", qualifiedByName = "toEducationSystemRef")
    GradeLevelResponse toResponse(GradeLevelEntity entity);

    List<GradeLevelResponse> toResponseList(List<GradeLevelEntity> entities);

    @Named("toEducationSystemRef")
    default GradeLevelEducationSystemRef toEducationSystemRef(EducationSystemEntity es) {
        if (es == null) return null;
        return new GradeLevelEducationSystemRef(es.getId(), es.getCode(), es.getName());
    }
}
