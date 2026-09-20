package ru.ildar.schoolpoint.question.enums;

/**
 * Типы вопросов в системе SchoolPoint.
 *
 * <p>Определяет структуру ответа: choice-типы используют {@code options},
 * текстовые типы — {@code correctAnswer}.
 */
public enum QuestionType {
    SINGLE_CHOICE,
    MULTIPLE_CHOICE,
    TRUE_FALSE,
    SHORT_TEXT,
    NUMBER,
    MATCHING,
    ORDERING,
    EXPRESSION,
    FILL_IN_BLANKS,
    INTERACTIVE_PDF
}
