package ru.ildar.schoolpoint.math.fraction.recommendation;

/**
 * Типы педагогических рекомендаций по формам дробей.
 * 
 * <p>Не влияют на математическую оценку (VERIFIED/NOT_VERIFIED).
 * Используются только для отображения советов ученику.
 */
public enum RecommendationType {
    
    /**
     * Рекомендовать выделение целой части из неправильной дроби.
     * Условие: isImproper && !isIntegerValue
     */
    EXTRACT_WHOLE_PART,
    
    /**
     * Рекомендовать сокращение дроби.
     * Условие: isReducible (и не isZero per K4)
     */
    REDUCE_FRACTION,
    
    /**
     * Рекомендовать оба преобразования: сокращение и выделение целой части.
     * Условие: isImproper && isReducible && !isIntegerValue
     */
    BOTH
}
