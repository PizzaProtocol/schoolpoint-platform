package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import java.math.BigInteger;
import java.util.Objects;

/**
 * Сырые значения дроби — три явные пары (J5/K1).
 * 
 * <p>Устраняет противоречие «до/после нормализации» в одном поле.
 * 
 * <p><b>Пара (а) — исходные значения как в AST (после unwrapOuterSigns):</b>
 * <ul>
 *   <li>{@code originalNumerator} — числитель со знаком как есть</li>
 *   <li>{@code originalDenominator} — знаменатель со знаком как есть</li>
 * </ul>
 * Используются для {@code isReducible} (gcd по модулю).
 * 
 * <p><b>Пара (б) — после переноса знака в числитель:</b>
 * <ul>
 *   <li>{@code normalizedNumerator} — знаменатель всегда > 0</li>
 *   <li>{@code normalizedDenominator} — всегда > 0</li>
 * </ul>
 * 
 * <p><b>Пара (в) — Rational после полного сокращения:</b>
 * <ul>
 *   <li>{@code normalizedValue} — каноническая форма (gcd=1, d>0, знак в числителе)</li>
 * </ul>
 * Используются для {@code isProper}/{@code isImproper}.
 */
public record RawFraction(
    BigInteger originalNumerator,
    BigInteger originalDenominator,
    BigInteger normalizedNumerator,
    BigInteger normalizedDenominator,
    Rational normalizedValue
) {
    public RawFraction {
        Objects.requireNonNull(originalNumerator);
        Objects.requireNonNull(originalDenominator);
        Objects.requireNonNull(normalizedNumerator);
        Objects.requireNonNull(normalizedDenominator);
        Objects.requireNonNull(normalizedValue);
        
        if (normalizedDenominator.signum() <= 0) {
            throw new IllegalArgumentException("normalizedDenominator must be > 0");
        }
    }
    
    /**
     * Создаёт RawFraction из двух чисел (операнды деления).
     * Выполняет нормализацию знака и сокращение.
     * 
     * @param num числитель (как есть из AST)
     * @param den знаменатель (как есть из AST)
     * @param guard ResourceGuard для тарификации (может быть null)
     */
    public static RawFraction from(BigInteger num, BigInteger den, 
                                   ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard guard) {
        Objects.requireNonNull(num, "numerator must not be null");
        Objects.requireNonNull(den, "denominator must not be null");
        if (den.signum() == 0) {
            throw new ArithmeticException("Denominator must not be zero");
        }
        
        // (а) Исходные значения как есть (K1: внешний знак НЕ применён)
        BigInteger originalNum = num;
        BigInteger originalDen = den;
        
        // (б) Нормализация: перенос знака в числитель, знаменатель > 0
        BigInteger normNum = num;
        BigInteger normDen = den;
        if (normDen.signum() < 0) {
            normNum = normNum.negate();
            normDen = normDen.negate();
        }
        
        // (в) Каноническое значение (сокращение)
        Rational normValue = Rational.of(normNum, normDen);
        
        return new RawFraction(originalNum, originalDen, normNum, normDen, normValue);
    }
    
    /**
     * Сократима ли дробь? gcd(|originalNum|, |originalDen|) > 1.
     * Вычисляется из исходных значений (J5).
     */
    public boolean isReducible() {
        BigInteger absNum = originalNumerator.abs();
        BigInteger absDen = originalDenominator.abs();
        BigInteger g = absNum.gcd(absDen);
        return g.compareTo(BigInteger.ONE) > 0; // gcd > 1
    }
    
    /**
     * Правильная ли дробь? |normalizedValue.numerator| < normalizedValue.denominator.
     * Вычисляется из normalizedValue (J5).
     */
    public boolean isProper() {
        return normalizedValue.getNumerator().abs().compareTo(normalizedValue.getDenominator()) < 0;
    }
    
    /**
     * Неправильная ли дробь? |normalizedValue.numerator| >= normalizedValue.denominator.
     */
    public boolean isImproper() {
        return !isProper() && !normalizedValue.isZero();
    }
    
    /**
     * Целое ли число? normalizedValue.denominator == 1.
     */
    public boolean isIntegerValue() {
        return normalizedValue.isInteger();
    }
    
    /**
     * Можно ли выделить целую часть? isImproper && !isZero.
     */
    public boolean canExtractWholePart() {
        return isImproper();
    }
    
    /**
     * Нулевая ли дробь?
     */
    public boolean isZero() {
        return normalizedValue.isZero();
    }
}
