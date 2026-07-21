package ru.ildar.schoolpoint.question.dto;

public record StudentProgressResponse(
    Long studentProfileId,
    Integer totalXp,
    Integer level,
    Long totalAnsweredQuestions,
    Long correctAnswers,
    Long wrongAnswers,
    Long solvedQuestions,
    Long unsolvedQuestions
) {}
