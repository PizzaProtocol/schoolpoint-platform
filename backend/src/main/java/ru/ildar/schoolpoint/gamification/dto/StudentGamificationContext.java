package ru.ildar.schoolpoint.gamification.dto;

public record StudentGamificationContext(
    long correctAnswersCount,
    long wrongAnswersCount,
    long solvedQuestionsCount,
    int totalXp,
    int level
) {
}
