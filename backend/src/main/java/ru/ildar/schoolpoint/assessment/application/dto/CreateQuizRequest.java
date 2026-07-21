package ru.ildar.schoolpoint.assessment.application.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateQuizRequest(
        @NotBlank String title,
        String description,
        String status,
        Long lessonId,
        String quizType,
        Integer timeLimitMinutes,
        Integer attemptLimit,
        boolean randomOrder,
        boolean shuffleAnswers,
        Integer passingScorePercent
) {
}
