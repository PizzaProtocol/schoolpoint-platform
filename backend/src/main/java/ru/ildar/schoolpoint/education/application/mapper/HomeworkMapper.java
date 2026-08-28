package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.HomeworkResponse;
import ru.ildar.schoolpoint.education.domain.model.Homework;

@Mapper(componentModel = "spring")
public interface HomeworkMapper {

    @Mapping(source = "lesson.id", target = "lessonId")
    @Mapping(source = "status", target = "status")
    HomeworkResponse toResponse(Homework homework);
}
