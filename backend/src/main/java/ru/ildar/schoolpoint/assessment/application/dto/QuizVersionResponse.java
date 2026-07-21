package ru.ildar.schoolpoint.assessment.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record QuizVersionResponse(
        UUID id,
        int versionNumber,
        String title,
        String description,
        String quizType,
        String status,
        Integer timeLimitMinutes,
        Integer attemptLimit,
        boolean randomOrder,
        boolean shuffleAnswers,
        Integer passingScorePercent,
        List<QuizQuestionResponse> questions,
        Instant createdAt
) {
}
