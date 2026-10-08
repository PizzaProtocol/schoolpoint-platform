package ru.ildar.schoolpoint.assessment.application.dto.sentence;

import java.util.List;
import java.util.UUID;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;

public record StudentSentenceBuilderQuestionResponse(
        UUID questionVersionId,
        String questionText,
        List<SentenceToken> tokens,
        int points,
        AnswerFeedbackMode answerFeedbackMode
) {
}
