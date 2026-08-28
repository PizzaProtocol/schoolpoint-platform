package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.domain.model.Exercise;

@Mapper(componentModel = "spring")
public interface ExerciseMapper {

    ExerciseResponse toResponse(Exercise exercise);
}
