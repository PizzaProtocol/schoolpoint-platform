package ru.ildar.schoolpoint.math.fraction;

/**
 * Позиция знака в OriginalForm (J4/K1).
 * Фиксирует знак числителя/знаменателя В AST после unwrapOuterSigns.
 * Внешний знак НЕ попадает сюда — только в OriginalForm.outerUnarySignCount.
 */
public enum SignPosition {
    /** Знака нет (положительное число или 0) */
    NONE,
    /** Явный унарный плюс: UnaryNode(PLUS, ...) */
    PLUS,
    /** Явный унарный минус: UnaryNode(MINUS, ...) */
    MINUS
}
