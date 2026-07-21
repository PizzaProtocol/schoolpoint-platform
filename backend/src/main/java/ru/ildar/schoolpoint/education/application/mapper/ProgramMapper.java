package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.domain.model.Program;

@Mapper(componentModel = "spring")
public interface ProgramMapper {

    ProgramMapper INSTANCE = Mappers.getMapper(ProgramMapper.class);

    ProgramResponse toResponse(Program program);
}
