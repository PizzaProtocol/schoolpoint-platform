package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.education.application.dto.LessonDraftResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

@Mapper(componentModel = "spring")
public interface LessonMapper {

    LessonMapper INSTANCE = Mappers.getMapper(LessonMapper.class);

    @Mapping(source = "topic.id", target = "topicId")
    @Mapping(source = "topic.title", target = "topicTitle")
    @Mapping(source = "activities", target = "activities")
    @Mapping(target = "readinessSummary", ignore = true)
    @Mapping(target = "warnings", ignore = true)
    LessonResponse toResponse(Lesson lesson);

    @Mapping(source = "topic.id", target = "topicId")
    @Mapping(source = "topic.title", target = "topicTitle")
    @Mapping(target = "readinessSummary", ignore = true)
    LessonDraftResponse toDraftResponse(Lesson lesson);

    LessonResponse.ActivityResponse toActivityResponse(Activity activity);
}
