package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.domain.model.Topic;

@Mapper(componentModel = "spring")
public interface TopicMapper {

    @Mapping(source = "programGradeSubject.id", target = "programGradeSubjectId")
    @Mapping(source = "programGradeSubject.subject.name", target = "subjectName")
    @Mapping(source = "targetLessonsCount", target = "targetLessonsCount")
    @Mapping(target = "curriculumId", ignore = true)
    @Mapping(target = "curriculumTitle", ignore = true)
    @Mapping(target = "lessonCount", ignore = true)
    @Mapping(target = "activityCount", ignore = true)
    TopicResponse toResponse(Topic topic);
}
