package ru.ildar.schoolpoint.onboarding.dto;

public record QuizSubmitResponse(
    int earnedXp,
    int newLevel,
    int newStreak,
    int correctAnswers
) {}