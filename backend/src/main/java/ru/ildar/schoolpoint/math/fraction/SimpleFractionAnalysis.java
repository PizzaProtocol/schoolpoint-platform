package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import java.math.BigInteger;

/**
 * Результат анализа simple-дроби (J5/J6/K4).
 * 
 * <p>Все характеристики вычисляются (без бюджета, операнды — числа).
 * 
 * <p>0/5 — нормализация нуля (K4): canonical = 0/1, isReducible=true по gcd(0,d)=d>1,
 * но шаг REDUCE_FRACTION не создаётся (Stage 2 §2.5, §2.6 negative contract).
 * Решение о рекомендации — Этап 4.
 */
public final class SimpleFractionAnalysis {
    
    private final RawFraction rawFraction;
    private final OriginalForm originalForm;
    private final Rational normalizedValue;
    private final boolean isReducible;
    private final boolean isProper;
    private final boolean isImproper;
    private final boolean isIntegerValue;
    private final boolean canExtractWholePart;
    private final boolean isZero;
    
    public SimpleFractionAnalysis(RawFraction rawFraction, OriginalForm originalForm) {
        this.rawFraction = rawFraction;
        this.originalForm = originalForm;
        this.normalizedValue = rawFraction.normalizedValue();
        this.isReducible = rawFraction.isReducible();
        this.isProper = rawFraction.isProper();
        this.isImproper = rawFraction.isImproper();
        this.isIntegerValue = rawFraction.isIntegerValue();
        this.canExtractWholePart = rawFraction.canExtractWholePart();
        this.isZero = rawFraction.isZero();
    }
    
    public RawFraction getRawFraction() {
        return rawFraction;
    }
    
    public OriginalForm getOriginalForm() {
        return originalForm;
    }
    
    public Rational getNormalizedValue() {
        return normalizedValue;
    }
    
    public boolean isReducible() {
        return isReducible;
    }
    
    public boolean isProper() {
        return isProper;
    }
    
    public boolean isImproper() {
        return isImproper;
    }
    
    public boolean isIntegerValue() {
        return isIntegerValue;
    }
    
    public boolean canExtractWholePart() {
        return canExtractWholePart;
    }
    
    public boolean isZero() {
        return isZero;
    }
    
    /**
     * Проверка нормализации нуля (K4): 0/d → 0/1.
     */
    public boolean isNormalizedZero() {
        return isZero && normalizedValue.getDenominator().equals(BigInteger.ONE);
    }
}
