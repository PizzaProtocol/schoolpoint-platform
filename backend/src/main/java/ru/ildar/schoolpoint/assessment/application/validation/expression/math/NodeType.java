package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Типы узлов AST для EXPRESSION v1 и расширения math-core-extension-v1 (L_ext).
 *
 * <p>Типы соответствуют грамматике L_v1 и L_ext.
 */
public enum NodeType {
    /** Числовой литерал: целое или десятичное число. */
    NUMBER,

    /** Унарная операция: +expr или -expr. */
    UNARY,

    /** Бинарная операция: left op right (для + и -). */
    BINARY,

    /** Цепочка операций умножения и деления (* / × ÷). */
    CHAIN,

    /** Скобки: (expr). Сохраняются для точного восстановления структуры. */
    PARENTHESES,

    // === Новые типы для L_ext (math-core-extension-v1) ===

    /** Возведение в степень: base ^ exponent. */
    POWER,

    /** Корень n-й степени: \sqrt[n]{radicand} или \sqrt{radicand} (n=2 по умолчанию). */
    ROOT,

    /** Модуль: |expr| или abs(expr). */
    ABS,

    /** Процент: expr % или p % q. */
    PERCENT,

    /** LaTeX-дробь: \frac{num}{den}, \dfrac{num}{den}, \tfrac{num}{den}, \cfrac{num}{den}.
     *  Атомарный узел, изолированный от внешних ChainNode. */
    FRACTION,

    /** Неявное умножение (явно запрещено в L_ext, но узел нужен для диагностики). */
    IMPLICIT_MULTIPLY
}
