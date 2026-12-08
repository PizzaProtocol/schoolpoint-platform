package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import java.util.Objects;

/**
 * Результат извлечения дроби Extractor'ом (H4).
 * 
 * <p>Extractor НИКОГДА не бросает исключения — только Optional.empty().
 * Все ошибки оценки (бюджет, деление на 0, неподдерж. операции) ловятся внутри
 * и преобразуются в Optional.empty(). Вызывающий код решает, какой статус вернуть.
 */
public record ExtractedFraction(
    /** Внутренний узел деления (после unwrap): BinaryNode(DIVIDE) или FracNode */
    AstNode divisionNode,
    /** Информация о внешних знаках (J1) */
    SignInfo signInfo,
    /** Сырые значения дроби: 3 пары (J5) */
    RawFraction rawFraction,
    /** Структура исходных знаков (J4) */
    OriginalForm originalForm,
    /** Классификация: SIMPLE / COMPOUND (J2) */
    StandaloneFractionClassifier.Classification classification
) {
    public ExtractedFraction {
        Objects.requireNonNull(divisionNode);
        Objects.requireNonNull(signInfo);
        Objects.requireNonNull(rawFraction);
        Objects.requireNonNull(originalForm);
        Objects.requireNonNull(classification);
    }
    
    /**
     * Проверяет, является ли извлечённая дробь SIMPLE.
     */
    public boolean isSimple() {
        return classification == StandaloneFractionClassifier.Classification.SIMPLE;
    }
    
    /**
     * Проверяет, является ли извлечённая дробь COMPOUND.
     */
    public boolean isCompound() {
        return classification == StandaloneFractionClassifier.Classification.COMPOUND;
    }
}
