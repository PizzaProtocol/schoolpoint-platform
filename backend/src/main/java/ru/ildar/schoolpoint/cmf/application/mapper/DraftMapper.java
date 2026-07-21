package ru.ildar.schoolpoint.cmf.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.cmf.application.dto.DraftResponse;
import ru.ildar.schoolpoint.cmf.domain.model.Draft;

@Mapper(componentModel = "spring")
public interface DraftMapper {

    DraftMapper INSTANCE = Mappers.getMapper(DraftMapper.class);

    @Mapping(source = "contentReference.contentType", target = "contentType")
    @Mapping(source = "contentReference.contentId", target = "contentId")
    @Mapping(source = "workflowState.status", target = "workflowStatus")
    @Mapping(source = "workflowState.lastTransitionAt", target = "lastTransitionAt")
    @Mapping(source = "ownership.authorId", target = "authorId")
    @Mapping(source = "ownership.publisherId", target = "publisherId")
    @Mapping(source = "visibility.scope", target = "visibilityScope")
    DraftResponse toResponse(Draft draft);
}
