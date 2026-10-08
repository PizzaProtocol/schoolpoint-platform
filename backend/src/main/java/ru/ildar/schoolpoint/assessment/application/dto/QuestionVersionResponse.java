package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;

public record QuestionVersionResponse(
        UUID id,
        int versionNumber,
        String title,
        String questionText,
        String explanation,
        String questionType,
        int difficultyLevel,
        int points,
        Integer xpReward,
        String status,
        String contentScope,
        Long subjectId,
        Long topicId,
        Long chapterId,
        long version,
        List<TagResponse> tags,
         List<QuestionOptionResponse> options,
         InputQuestionContent content,
         SentenceBuilderContent sentenceBuilderContent,
         AnswerFeedbackMode answerFeedbackMode,
        Instant createdAt
) {
}
