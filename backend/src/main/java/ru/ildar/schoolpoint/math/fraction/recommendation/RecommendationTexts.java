package ru.ildar.schoolpoint.math.fraction.recommendation;

/**
 * Константы текстов рекомендаций.
 * 
 * <p><b>Никаких чисел, gcd, сокращённых дробей, целых частей.</b>
 * Тексты — константы, не генерируются динамически.
 * 
 * <p>Формулировки нейтральные, не раскрывают результат преобразования.
 */
public final class RecommendationTexts {
    
    private RecommendationTexts() {}
    
    /**
     * Рекомендация выделить целую часть.
     * Условие: неправильная дробь, не являющаяся целым числом.
     */
    public static final String EXTRACT_WHOLE_PART = 
        "Эту дробь можно записать как смешанное число. Попробуй выделить целую часть.";
    
    /**
     * Рекомендация сократить дробь.
     * Условие: сократимая дробь (не ноль per K4).
     */
    public static final String REDUCE_FRACTION = 
        "Эту дробь можно сократить. Попробуй найти общий делитель числителя и знаменателя.";
    
    /**
     * Рекомендация выполнить оба преобразования.
     * Условие: дробь и неправильная (не целое), и сократима.
     */
    public static final String BOTH = 
        "Дробь можно сократить и выделить целую часть. Попробуй выполнить оба преобразования.";
    
    // Technical/diagnostic texts (NOT for student UI)
    
    /**
     * Диагностический текст для compound NOT_EVALUABLE.
     * НЕ для показа ученику — только для логов/админов.
     */
    public static final String COMPOUND_NOT_EVALUABLE_DIAGNOSTIC = 
        "Выражение в дроби не может быть вычислено: %s";
    
    /**
     * Диагностический текст для compound BUDGET_EXHAUSTED.
     * НЕ для показа ученику — только для диагностики.
     */
    public static final String COMPOUND_BUDGET_EXHAUSTED_DIAGNOSTIC = 
        "Дробь слишком сложна для анализа";
    
    /**
     * Диагностический текст для TECHNICAL_FAILURE.
     * Только для логов админов.
     */
    public static final String COMPOUND_TECHNICAL_FAILURE_DIAGNOSTIC = 
        "Технический сбой при анализе дроби";
    
    /**
     * Диагностический текст для NotAnalyzedFractionResult.
     * Только для логов.
     */
    public static final String NOT_ANALYZED_DIAGNOSTIC = 
        "Узел не проанализирован: %s";
}
