package ru.ildar.schoolpoint.question.dto;

public record SubmitAnswerResponse(
    boolean correct,
    Integer earnedPoints,
    Integer totalXp,
    String correctAnswer
) {}
