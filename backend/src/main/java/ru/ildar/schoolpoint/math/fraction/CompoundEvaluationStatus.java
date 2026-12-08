package ru.ildar.schoolpoint.math.fraction;

/**
 * Статус оценки compound-дроби (G3/H3/J3/K3).
 * 
 * <p>При статусе ≠ EVALUATED все характеристики (isReducible, isProper и т.д.)
 * должны быть null (не false).
 */
public enum CompoundEvaluationStatus {
    /** Успешно оценено: все характеристики заполнены */
    EVALUATED,
    
    /** Невычислимо: неподдерж. операция, ошибка AST, деление на 0 при оценке */
    NOT_EVALUABLE,
    
    /** Исчерпан бюджет AST (MAX_AST_BUDGET) — K3 */
    BUDGET_EXHAUSTED,
    
    /** Технический сбой (неожиданное исключение) */
    TECHNICAL_FAILURE
}
