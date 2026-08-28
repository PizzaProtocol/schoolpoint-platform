package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemResponse;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;

@Mapper(componentModel = "spring")
public interface HomeworkItemMapper {

    @Mapping(source = "itemType", target = "type")
    @Mapping(source = "exercise.id", target = "exerciseId")
    @Mapping(source = "test.id", target = "testId")
    HomeworkItemResponse toResponse(HomeworkItem item);
}
