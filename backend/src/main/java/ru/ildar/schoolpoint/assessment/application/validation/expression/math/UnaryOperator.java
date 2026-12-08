package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Унарные операторы для EXPRESSION v1.
 *
 * <p>Поддерживает унарный плюс и унарный минус.
 * Унарный плюс сохраняет значение, унарный минус меняет знак.
 */
public enum UnaryOperator {
    /** Унарный плюс: +expr */
    PLUS,

    /** Унарный минус: -expr */
    MINUS
}
