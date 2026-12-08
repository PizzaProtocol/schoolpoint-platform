package ru.ildar.schoolpoint.math.fraction;

/**
 * Информация о внешних знаках, собранная unwrapOuterSigns (J1/K1/K5).
 * 
 * <p>Не является частью контракта FractionFormAnalysis — только для внутреннего
 * аудита и дебаггинга парсера (K5).
 */
public record SignInfo(
    /** Число внешних унарных минусов (после unwrap). Чётное = +, нечётное = - */
    int unaryMinusCount,
    /** Был ли внешний унарный плюс (для аудита/дебагга избыточного '+') */
    boolean hasOuterPlus,
    /** Были ли внешние скобки (ParenthesesNode) */
    boolean hadParentheses
) {
    public SignInfo {
        if (unaryMinusCount < 0) {
            throw new IllegalArgumentException("unaryMinusCount must be >= 0");
        }
    }
    
    public static SignInfo empty() {
        return new SignInfo(0, false, false);
    }
}
