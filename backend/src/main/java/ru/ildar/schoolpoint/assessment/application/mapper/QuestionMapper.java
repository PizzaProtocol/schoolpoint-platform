package ru.ildar.schoolpoint.assessment.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;

import java.util.List;

@Mapper(componentModel = "spring", uses = InputContentJsonMapper.class)
public interface QuestionMapper {

    @Mapping(source = "id", target = "id")
    @Mapping(source = "createdBy", target = "createdBy")
    @Mapping(source = "exercise.id", target = "exerciseId")
    @Mapping(target = "currentVersion", expression = "java(toCurrentVersionResponse(question))")
    @Mapping(target = "publishedVersion", expression = "java(toPublishedVersionResponse(question))")
    @Mapping(source = "snapshotId", target = "snapshotId")
    @Mapping(source = "createdAt", target = "createdAt")
    @Mapping(source = "updatedAt", target = "updatedAt")
    @Mapping(source = "version", target = "version")
    @Mapping(source = "versions", target = "versions")
    QuestionResponse toResponse(QuestionEntity question);

    default QuestionResponse toResponse(QuestionEntity question, QuestionVersionEntity currentVersion) {
        QuestionResponse response = toResponse(question);
        return new QuestionResponse(
            response.id(), response.createdBy(), response.exerciseId(),
            toVersionResponse(currentVersion), response.publishedVersion(),
            response.snapshotId(), response.createdAt(), response.updatedAt(),
            response.version(), response.versions()
        );
    }

    default QuestionVersionResponse toCurrentVersionResponse(QuestionEntity question) {
        return question.getCurrentVersion()
                .map(this::toVersionResponse)
                .orElse(null);
    }

    default QuestionVersionResponse toPublishedVersionResponse(QuestionEntity question) {
        return question.getPublishedVersion()
                .map(this::toVersionResponse)
                .orElse(null);
    }

    @Mapping(source = "id", target = "id")
    @Mapping(source = "versionNumber", target = "versionNumber")
    @Mapping(source = "title", target = "title")
    @Mapping(source = "questionText", target = "questionText")
    @Mapping(source = "explanation", target = "explanation")
    @Mapping(source = "questionType", target = "questionType")
    @Mapping(source = "difficultyLevel", target = "difficultyLevel")
    @Mapping(source = "points", target = "points")
    @Mapping(source = "xpReward", target = "xpReward")
    @Mapping(source = "status", target = "status")
    @Mapping(source = "contentScope", target = "contentScope")
    @Mapping(source = "subjectId", target = "subjectId")
    @Mapping(source = "topicId", target = "topicId")
    @Mapping(source = "chapterId", target = "chapterId")
    @Mapping(source = "version", target = "version")
    @Mapping(source = "tags", target = "tags")
    @Mapping(source = "options", target = "options")
    @Mapping(source = "contentJson", target = "content")
    @Mapping(source = "answerFeedbackMode", target = "answerFeedbackMode")
    @Mapping(source = "createdAt", target = "createdAt")
    QuestionVersionResponse toVersionResponse(QuestionVersionEntity version);

    List<QuestionVersionResponse> toVersionResponseList(List<QuestionVersionEntity> versions);
}
