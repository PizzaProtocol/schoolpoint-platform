package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.domain.model.Program;

@Mapper(componentModel = "spring")
public interface ProgramMapper {

    ProgramMapper INSTANCE = Mappers.getMapper(ProgramMapper.class);

    @Mapping(source = "educationSystem.id", target = "educationSystemId")
    @Mapping(source = "educationSystem.name", target = "educationSystemName")
    @Mapping(target = "status", source = "program", qualifiedByName = "mapStatus")
    @Mapping(target = "gradeCount", ignore = true)
    @Mapping(target = "subjectCount", ignore = true)
    ProgramResponse toResponse(Program program);

    @Named("mapStatus")
    default String mapStatus(Program program) {
        if (program.isArchived()) return "ARCHIVED";
        if (program.isPublished()) return "PUBLISHED";
        return "DRAFT";
    }
}
