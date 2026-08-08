package ru.ildar.schoolpoint.content.context.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import ru.ildar.schoolpoint.content.context.dto.GradeContextResponse;
import ru.ildar.schoolpoint.content.context.dto.ProgramContextResponse;
import ru.ildar.schoolpoint.content.context.dto.SubjectContextResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramStatus;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

@Mapper(componentModel = "spring")
public interface ContextMapper {

    @Mapping(target = "name", source = "title")
    @Mapping(target = "educationSystemId", source = "educationSystem.id")
    @Mapping(target = "isArchived", source = "isArchived")
    @Mapping(target = "status", source = "program", qualifiedByName = "mapStatus")
    ProgramContextResponse toProgramResponse(Program program);

    SubjectContextResponse toSubjectResponse(SubjectEntity subject);

    GradeContextResponse toGradeResponse(GradeLevelEntity grade);

    @Named("mapStatus")
    default ProgramStatus mapStatus(Program program) {
        return program.getStatus();
    }
}
