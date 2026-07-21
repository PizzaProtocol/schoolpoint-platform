package ru.ildar.schoolpoint.cmf.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.cmf.application.dto.ModerationTaskResponse;
import ru.ildar.schoolpoint.cmf.domain.model.ModerationComment;
import ru.ildar.schoolpoint.cmf.domain.model.ModerationDecision;
import ru.ildar.schoolpoint.cmf.domain.model.ModerationTask;

@Mapper(componentModel = "spring")
public interface ModerationTaskMapper {

    ModerationTaskMapper INSTANCE = Mappers.getMapper(ModerationTaskMapper.class);

    @Mapping(target = "decisions", source = "decisions")
    @Mapping(target = "comments", source = "comments")
    ModerationTaskResponse toResponse(ModerationTask task);

    ModerationTaskResponse.DecisionResponse toDecisionResponse(ModerationDecision decision);

    ModerationTaskResponse.CommentResponse toCommentResponse(ModerationComment comment);
}
