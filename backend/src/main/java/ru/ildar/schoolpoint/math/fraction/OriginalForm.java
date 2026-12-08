package ru.ildar.schoolpoint.math.fraction;

import java.util.Objects;

/**
 * Структура исходной формы знака дроби (J4/K1/K5).
 * 
 * <p>Заменяет enum. Фиксирует:
 * <ul>
 *   <li>{@code numeratorSign} — знак числителя в AST (после unwrapOuterSigns). 
 *       NONE/PLUS/MINUS от внутреннего UnaryNode.</li>
 *   <li>{@code denominatorSign} — знак знаменателя в AST (аналогично).</li>
 *   <li>{@code outerUnarySignCount} — число ВНЕШНИХ унарных минусов 
 *       (из SignInfo.unaryMinusCount). Чётное = знак +, нечётное = знак -.</li>
 * </ul>
 * 
 * <p>ВАЖНО: {@code hasOuterPlus} и {@code hadParentheses} из SignInfo 
 * НЕ входят в OriginalForm (K5) — только для аудита.
 * 
 * <p>OriginalForm — только для внутренней классификации и аудита.
 * НЕ порождает автоматических рекомендаций (Этап 4).
 */
public record OriginalForm(
    SignPosition numeratorSign,
    SignPosition denominatorSign,
    int outerUnarySignCount
) {
    public OriginalForm {
        Objects.requireNonNull(numeratorSign, "numeratorSign must not be null");
        Objects.requireNonNull(denominatorSign, "denominatorSign must not be null");
        if (outerUnarySignCount < 0) {
            throw new IllegalArgumentException("outerUnarySignCount must be >= 0");
        }
    }
    
    /**
     * Создаёт OriginalForm для простой дроби без внешних знаков.
     */
    public static OriginalForm simple() {
        return new OriginalForm(SignPosition.NONE, SignPosition.NONE, 0);
    }
}
