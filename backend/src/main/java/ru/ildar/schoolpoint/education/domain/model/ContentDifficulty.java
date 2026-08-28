package ru.ildar.schoolpoint.education.domain.model;

/**
 * Уровень сложности учебного контента (Activity).
 * <p>
 * Используется для домашних заданий и учебных активностях.
 * Не связан с {@code QuestionVersionEntity.difficultyLevel} (int 1-5)
 * и с {@code QuestionDifficulty} (legacy модуль вопросов).
 */
public enum ContentDifficulty {
    EASY,
    MEDIUM,
    HARD
}
