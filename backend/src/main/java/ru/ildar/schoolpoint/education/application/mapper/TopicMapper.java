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
    TopicResponse toResponse(Topic topic);
}
