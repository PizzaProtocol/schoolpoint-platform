package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import java.math.BigInteger;

/**
 * Результат анализа compound-дроби (G3/H3/J3/K3).
 * 
 * <p>Характеристики nullable (Boolean, не boolean): null при статусе ≠ EVALUATED.
 * 
 * <p>Для compound isReducible ВСЕГДА null (не вычисляется для составных операндов).
 * 
 * <p>Маппинг EvaluationException.errorCode → CompoundEvaluationStatus по J3/K3:
 * <ul>
 *   <li>BUDGET_EXHAUSTED → BUDGET_EXHAUSTED</li>
 *   <li>DIVISION_BY_ZERO → NOT_EVALUABLE</li>
 *   <li>UNSUPPORTED_OPERATION, INVALID_EXPRESSION, MAX_DEPTH_EXCEEDED, 
 *       NUMBER_TOO_LARGE, EXPONENT_OUT_OF_RANGE, ROOT_INDEX_OUT_OF_RANGE,
 *       EVEN_ROOT_OF_NEGATIVE, EXACT_ROOT_NOT_EXISTS, RESULT_BITS_EXCEEDED,
 *       TEMP_BITS_EXCEEDED, ZERO_POWER_ZERO, ZERO_NEGATIVE_POWER → NOT_EVALUABLE</li>
 *   <li>EVALUATION_ERROR, любой другой → NOT_EVALUABLE (консервативно)</li>
 * </ul>
 * <p>Мёртвый catch (ResourceExhaustedException) НЕ добавляется (K3) — 
 * он перехватывается внутри Evaluator и оборачивается в EvaluationException(BUDGET_EXHAUSTED).
 */
public final class CompoundFractionAnalysis {
    
    private final CompoundEvaluationStatus status;
    private final Rational value;
    private final Boolean isProper;
    private final Boolean isImproper;
    private final Boolean isIntegerValue;
    private final Boolean canExtractWholePart;
    // isReducible всегда null для compound
    private final Boolean isReducible;
    private final Boolean isZero;
    
    private CompoundFractionAnalysis(Builder builder) {
        this.status = builder.status;
        this.value = builder.value;
        this.isProper = builder.isProper;
        this.isImproper = builder.isImproper;
        this.isIntegerValue = builder.isIntegerValue;
        this.canExtractWholePart = builder.canExtractWholePart;
        this.isReducible = builder.isReducible;
        this.isZero = builder.isZero;
    }
    
    public CompoundEvaluationStatus getStatus() {
        return status;
    }
    
    public Rational getValue() {
        return value;
    }
    
    public Boolean getIsProper() {
        return isProper;
    }
    
    public Boolean getIsImproper() {
        return isImproper;
    }
    
    public Boolean getIsIntegerValue() {
        return isIntegerValue;
    }
    
    public Boolean getCanExtractWholePart() {
        return canExtractWholePart;
    }
    
    public Boolean getIsReducible() {
        return isReducible; // всегда null для compound
    }
    
    public Boolean getIsZero() {
        return isZero;
    }
    
    /**
     * Создаёт успешный результат.
     */
    public static CompoundFractionAnalysis evaluated(Rational value) {
        return new Builder(CompoundEvaluationStatus.EVALUATED)
            .value(value)
            .isProper(value.getNumerator().abs().compareTo(value.getDenominator()) < 0)
            .isImproper(!value.isZero() && value.getNumerator().abs().compareTo(value.getDenominator()) >= 0)
            .isIntegerValue(value.isInteger())
            .canExtractWholePart(!value.isZero() && value.getNumerator().abs().compareTo(value.getDenominator()) >= 0)
            .isReducible(null) // всегда null для compound
            .isZero(value.isZero())
            .build();
    }
    
    /**
     * Создаёт результат NOT_EVALUABLE.
     */
    public static CompoundFractionAnalysis notEvaluatable() {
        return new Builder(CompoundEvaluationStatus.NOT_EVALUABLE).build();
    }
    
    /**
     * Создаёт результат BUDGET_EXHAUSTED (K3).
     */
    public static CompoundFractionAnalysis budgetExhausted() {
        return new Builder(CompoundEvaluationStatus.BUDGET_EXHAUSTED).build();
    }
    
    /**
     * Создаёт результат TECHNICAL_FAILURE.
     */
    public static CompoundFractionAnalysis technicalFailure() {
        return new Builder(CompoundEvaluationStatus.TECHNICAL_FAILURE).build();
    }
    
    public static Builder builder() {
        return new Builder(CompoundEvaluationStatus.NOT_EVALUABLE);
    }
    
    public static final class Builder {
        private final CompoundEvaluationStatus status;
        private Rational value;
        private Boolean isProper;
        private Boolean isImproper;
        private Boolean isIntegerValue;
        private Boolean canExtractWholePart;
        private Boolean isReducible;
        private Boolean isZero;
        
        public Builder(CompoundEvaluationStatus status) {
            this.status = status;
        }
        
        public Builder value(Rational value) { this.value = value; return this; }
        public Builder isProper(Boolean isProper) { this.isProper = isProper; return this; }
        public Builder isImproper(Boolean isImproper) { this.isImproper = isImproper; return this; }
        public Builder isIntegerValue(Boolean isIntegerValue) { this.isIntegerValue = isIntegerValue; return this; }
        public Builder canExtractWholePart(Boolean canExtractWholePart) { this.canExtractWholePart = canExtractWholePart; return this; }
        public Builder isReducible(Boolean isReducible) { this.isReducible = isReducible; return this; }
        public Builder isZero(Boolean isZero) { this.isZero = isZero; return this; }
        
        public CompoundFractionAnalysis build() {
            return new CompoundFractionAnalysis(this);
        }
    }
}
