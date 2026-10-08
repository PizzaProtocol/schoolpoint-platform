package ru.ildar.schoolpoint.assessment.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.springframework.beans.factory.annotation.Autowired;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;

import java.util.List;

@Mapper(componentModel = "spring", uses = {InputContentJsonMapper.class, SentenceBuilderContentJsonMapper.class})
public abstract class QuestionMapper {

    @Autowired
    protected InputContentJsonMapper inputContentJsonMapper;

    @Autowired
    protected SentenceBuilderContentJsonMapper sentenceBuilderContentJsonMapper;

    @Mapping(source = "id", target = "id")
    @Mapping(source = "createdBy", target = "createdBy")
    @Mapping(target = "exerciseId", expression = "java(question.getExercise() != null ? question.getExercise().getId() : null)")
    @Mapping(target = "currentVersion", expression = "java(toCurrentVersionResponse(question))")
    @Mapping(target = "publishedVersion", expression = "java(toPublishedVersionResponse(question))")
    @Mapping(source = "snapshotId", target = "snapshotId")
    @Mapping(source = "createdAt", target = "createdAt")
    @Mapping(source = "updatedAt", target = "updatedAt")
    @Mapping(source = "version", target = "version")
    @Mapping(source = "versions", target = "versions")
    public abstract QuestionResponse toResponse(QuestionEntity question);

    public QuestionResponse toResponse(QuestionEntity question, QuestionVersionEntity currentVersion) {
        QuestionResponse response = toResponse(question);
        return new QuestionResponse(
            response.id(), response.createdBy(), response.exerciseId(),
            toVersionResponse(currentVersion), response.publishedVersion(),
            response.snapshotId(), response.createdAt(), response.updatedAt(),
            response.version(), response.versions()
        );
    }

    public QuestionVersionResponse toCurrentVersionResponse(QuestionEntity question) {
        return question.getCurrentVersion()
                .map(this::toVersionResponse)
                .orElse(null);
    }

    public QuestionVersionResponse toPublishedVersionResponse(QuestionEntity question) {
        return question.getPublishedVersion()
                .map(this::toVersionResponse)
                .orElse(null);
    }

    public QuestionVersionResponse toVersionResponse(QuestionVersionEntity version) {
        if (version == null) return null;
        if (version.getQuestionType() == QuestionType.SENTENCE_BUILDER) {
            return new QuestionVersionResponse(
                version.getId(),
                version.getVersionNumber(),
                version.getTitle(),
                version.getQuestionText(),
                version.getExplanation(),
                version.getQuestionType().name(),
                version.getDifficultyLevel(),
                version.getPoints(),
                version.getXpReward(),
                version.getStatus().name(),
                version.getContentScope().name(),
                version.getSubjectId(),
                version.getTopicId(),
                version.getChapterId(),
                version.getVersion(),
                version.getTags().stream().map(t -> new ru.ildar.schoolpoint.assessment.application.dto.TagResponse(t.getId(), t.getName(), t.getColor())).toList(),
                version.getOptions().stream().map(o -> new ru.ildar.schoolpoint.assessment.application.dto.QuestionOptionResponse(o.getId(), o.getText(), o.isCorrect(), o.getOrderNumber())).toList(),
                null,
                sentenceBuilderContentJsonMapper.mapContent(version.getContentJson()),
                version.getAnswerFeedbackMode(),
                version.getCreatedAt()
            );
        }
        return new QuestionVersionResponse(
            version.getId(),
            version.getVersionNumber(),
            version.getTitle(),
            version.getQuestionText(),
            version.getExplanation(),
            version.getQuestionType().name(),
            version.getDifficultyLevel(),
            version.getPoints(),
            version.getXpReward(),
            version.getStatus().name(),
            version.getContentScope().name(),
            version.getSubjectId(),
            version.getTopicId(),
            version.getChapterId(),
            version.getVersion(),
            version.getTags().stream().map(t -> new ru.ildar.schoolpoint.assessment.application.dto.TagResponse(t.getId(), t.getName(), t.getColor())).toList(),
            version.getOptions().stream().map(o -> new ru.ildar.schoolpoint.assessment.application.dto.QuestionOptionResponse(o.getId(), o.getText(), o.isCorrect(), o.getOrderNumber())).toList(),
            inputContentJsonMapper.mapContent(version.getContentJson()),
            null,
            version.getAnswerFeedbackMode(),
            version.getCreatedAt()
        );
    }

    public abstract List<QuestionVersionResponse> toVersionResponseList(List<QuestionVersionEntity> versions);
}
