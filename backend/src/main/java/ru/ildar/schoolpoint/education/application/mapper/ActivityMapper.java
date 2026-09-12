package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.domain.model.Activity;

@Mapper(componentModel = "spring")
public interface ActivityMapper {

    @Mapping(source = "lesson.id", target = "lessonId")
    @Mapping(source = "lesson.title", target = "lessonTitle")
    @Mapping(source = "exerciseReferenceId", target = "exerciseReferenceId")
    ActivityResponse toResponse(Activity activity);
}
