package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.math.BigInteger;
import java.util.Objects;
import java.util.Optional;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard.BoundCheck;

/**
 * Immutable exact rational number {@code n/d} with {@code d > 0} and {@code gcd(|n|, d) = 1}.
 * Zero is represented as {@code 0/1}. Sign is carried by numerator only.
 *
 * <p>All arithmetic operations are exact (no {@code double}/{@code float}).
 * Resource limits are enforced through an optional {@link ResourceGuard}:
 * <ul>
 *   <li>Bit lengths of reduced operands checked against {@code MAX_RESULT_BITS = 4096};</li>
 *   <li>Intermediate products checked against {@code MAX_TEMP_BITS = 8193}</li>
 *   (Variant B from math-core-extension-v1 §5.1);</li>
 *   <li>Result checked against {@code MAX_RESULT_BITS} after normalization.</li>
 * </ul>
 *
 * <p>{@code null} guard means "no budget enforcement" (backward compatibility).
 *
 * @see <a href="file:../../../../../../../../../../docs/specifications/math-core-extension-v1.md">math-core-extension-v1 Specification</a>
 */
public final class Rational {

    public static final int MAX_RESULT_BITS = ResourceGuard.MAX_RESULT_BITS;
    public static final int MAX_TEMP_BITS = ResourceGuard.MAX_TEMP_BITS;
    public static final int MAX_EXPONENT = ResourceGuard.MAX_EXPONENT;
    public static final int MAX_ROOT_INDEX = ResourceGuard.MAX_ROOT_INDEX;
    public static final int MIN_ROOT_INDEX = ResourceGuard.MIN_ROOT_INDEX;

    private static final BigInteger MAX_EXPONENT_BI = BigInteger.valueOf(MAX_EXPONENT);

    private final BigInteger numerator;
    private final BigInteger denominator;

    private static final BigInteger ZERO = BigInteger.ZERO;
    private static final BigInteger ONE = BigInteger.ONE;
    private static final BigInteger TWO = BigInteger.valueOf(2);

    private Rational(BigInteger numerator, BigInteger denominator) {
        this.numerator = numerator;
        this.denominator = denominator;
    }


    public BigInteger getNumerator() {
        return numerator;
    }

    public BigInteger getDenominator() {
        return denominator;
    }

    public boolean isZero() {
        return numerator.signum() == 0;
    }

    /**
     * Проверяет, является ли рациональное число целым (знаменатель = 1).
     */
    public boolean isInteger() {
        return denominator.equals(ONE);
    }

    /**
     * Возвращает значение как BigInteger, если число целое.
     * @throws ArithmeticException если число не целое
     */
    public BigInteger toBigInteger() {
        if (!isInteger()) {
            throw new ArithmeticException("Not an integer: " + this);
        }
        return numerator;
    }

    // ==================== Constructors & Normalization ====================

    /**
     * Создаёт нормализованное рациональное число.
     *
     * @param numerator   числитель (может быть отрицательным)
     * @param denominator знаменатель (должен быть > 0 после нормализации)
     * @return нормализованный Rational (d > 0, gcd(|n|, d) = 1, zero = 0/1)
     * @throws ArithmeticException если denominator == 0
     */
    public static Rational of(BigInteger numerator, BigInteger denominator) {
        Objects.requireNonNull(numerator);
        Objects.requireNonNull(denominator);
        if (denominator.signum() == 0) {
            throw new ArithmeticException("Denominator must not be zero");
        }
        // Перенос знака в числитель
        BigInteger n = numerator;
        BigInteger d = denominator;
        if (d.signum() < 0) {
            n = n.negate();
            d = d.negate();
        }
        if (n.signum() == 0) {
            return new Rational(ZERO, ONE);
        }
        BigInteger g = n.abs().gcd(d);
        return new Rational(n.divide(g), d.divide(g));
    }

    public static Rational of(BigInteger numerator) {
        return new Rational(numerator, ONE);
    }

    public static Rational of(long value) {
        return new Rational(BigInteger.valueOf(value), ONE);
    }

    /**
     * Парсит строковое представление числа в Rational.
     * Поддерживает целые числа, десятичные дроби (например, "3.14")
     * и обыкновенные дроби (например, "3/4", "-1/2").
     * Не использует double/float для сохранения точности.
     */
    public static Rational parse(String s) {
        Objects.requireNonNull(s, "Input string must not be null");
        String str = s.trim();
        if (str.isEmpty()) {
            throw new NumberFormatException("Empty string");
        }
        
        // Check for fraction
        int slashIndex = str.indexOf('/');
        if (slashIndex >= 0) {
            String numStr = str.substring(0, slashIndex).trim();
            String denStr = str.substring(slashIndex + 1).trim();
            BigInteger num = new BigInteger(numStr);
            BigInteger den = new BigInteger(denStr);
            return of(num, den);
        }
        
        // Check for decimal
        int dotIndex = str.indexOf('.');
        if (dotIndex >= 0) {
            String intPart = str.substring(0, dotIndex);
            String fracPart = str.substring(dotIndex + 1);
            String numStr = intPart + fracPart;
            BigInteger num = new BigInteger(numStr);
            BigInteger den = BigInteger.TEN.pow(fracPart.length());
            return of(num, den);
        }
        
        // Integer
        return of(new BigInteger(str));
    }

    // ==================== Arithmetic ====================

    public Rational add(Rational other, ResourceGuard guard) {
        ResourceGuard.payAdd(guard, numerator, other.numerator);
        BigInteger n = numerator.multiply(other.denominator).add(other.numerator.multiply(denominator));
        BigInteger d = denominator.multiply(other.denominator);
        return of(n, d);
    }

    // Backward compatibility
    public Rational add(Rational other) {
        return add(other, null);
    }

    public Rational subtract(Rational other, ResourceGuard guard) {
        ResourceGuard.payAdd(guard, numerator, other.numerator);
        BigInteger n = numerator.multiply(other.denominator).subtract(other.numerator.multiply(denominator));
        BigInteger d = denominator.multiply(other.denominator);
        return of(n, d);
    }

    // Backward compatibility
    public Rational subtract(Rational other) {
        return subtract(other, null);
    }

    public Rational multiply(Rational other, ResourceGuard guard) {
        ResourceGuard.payMul(guard, numerator, other.numerator);
        BigInteger n = numerator.multiply(other.numerator);
        ResourceGuard.payMul(guard, denominator, other.denominator);
        BigInteger d = denominator.multiply(other.denominator);
        return of(n, d);
    }

    // Backward compatibility
    public Rational multiply(Rational other) {
        return multiply(other, null);
    }

    public Rational divide(Rational other, ResourceGuard guard) {
        if (other.isZero()) {
            throw new RationalLimitException(RationalError.DIVISION_BY_ZERO, "Division by zero");
        }
        ResourceGuard.payMul(guard, numerator, other.denominator);
        BigInteger n = numerator.multiply(other.denominator);
        ResourceGuard.payMul(guard, denominator, other.numerator);
        BigInteger d = denominator.multiply(other.numerator);
        if (d.signum() < 0) {
            n = n.negate();
            d = d.negate();
        }
        return of(n, d);
    }

    // Backward compatibility
    public Rational divide(Rational other) {
        return divide(other, null);
    }

    public Rational negate() {
        return new Rational(numerator.negate(), denominator);
    }

    public Rational abs() {
        return numerator.signum() >= 0 ? this : negate();
    }

    public Rational reciprocal() {
        if (isZero()) {
            throw new RationalLimitException(RationalError.DIVISION_BY_ZERO, "Reciprocal of zero");
        }
        BigInteger n = denominator;
        BigInteger d = numerator;
        if (d.signum() < 0) {
            n = n.negate();
            d = d.negate();
        }
        return new Rational(n, d);
    }

    // ==================== Power ====================

    public Rational pow(long k) {
        return pow(k, null);
    }

    public Rational pow(long k, ResourceGuard guard) {
        return pow(BigInteger.valueOf(k), guard);
    }

    public Rational pow(BigInteger k) {
        return pow(k, null);
    }

    /**
     * Точное возведение в целую степень с контролем ресурсов (Variant B, §5.1/§5.6).
     *
     * <p>Алгоритм: бинарное возведение в степень (exponentiation by squaring).
     * На каждой итерации:
     * <ul>
     *   <li>проверка бита показателя (C_CMP);</li>
     *   <li>умножение результата на основание при установленномбите (C_MUL);</li>
     *   <li>проверка битности результата по {@code MAX_RESULT_BITS} (ранний отказ);</li>
     *   <li>сдвиг показателя (C_SHIFT);</li>
     *   <li>возведение основания в квадрат (C_MUL);</li>
     *   <li>проверка битности основания в квадрате (ранний отказ, сокращение невозможно).</li>
     * </ul>
     * Результат нормализуется и проверяется по {@code MAX_RESULT_BITS} (если guard != null).
     *
     * @param k     показатель степени (целое, может быть отрицательным)
     * @param guard ResourceGuard для тарификации и лимитов (может быть null)
     * @return this^k
     * @throws RationalLimitException с кодом {@link RationalError#EXPONENT_OUT_OF_RANGE}
     *         если |k| > MAX_EXPONENT (4096), {@link RationalError#ZERO_POWER_ZERO},
     *         {@link RationalError#ZERO_NEGATIVE_POWER}, {@link RationalError#RESULT_BITS_EXCEEDED}
     */
    public Rational pow(BigInteger k, ResourceGuard guard) {
        Objects.requireNonNull(k, "exponent must not be null");
        ResourceGuard.payCmp(guard);
        if (k.abs().compareTo(MAX_EXPONENT_BI) > 0) {
            throw new RationalLimitException(RationalError.EXPONENT_OUT_OF_RANGE,
                    "Exponent |k| > " + MAX_EXPONENT + " not allowed");
        }
        ResourceGuard.payCmp(guard);
        if (k.signum() == 0) {
            if (isZero()) {
                throw new RationalLimitException(RationalError.ZERO_POWER_ZERO, "0^0 is undefined");
            }
            return of(ONE);
        }
        ResourceGuard.payCmp(guard);
        if (isZero()) {
            if (k.signum() < 0) {
                throw new RationalLimitException(RationalError.ZERO_NEGATIVE_POWER,
                        "0^negative exponent is undefined");
            }
            return of(ZERO);
        }
        if (k.signum() < 0) {
            return reciprocal().pow(k.negate(), guard);
        }

        // §5.1: pow использует отдельные алгоритмические проверки; универсальное
        // применение MAX_TEMP_BITS / Варианта B к внутренним шагам не производится.
        BigInteger resultN = ONE, resultD = ONE;
        BigInteger baseN = numerator, baseD = denominator;
        BigInteger exp = k;
        while (exp.signum() > 0) {
            ResourceGuard.payCmp(guard); // проверка бита показателя
            if (exp.testBit(0)) {
                ResourceGuard.payMul(guard, resultN, baseN);
                resultN = resultN.multiply(baseN);
                ResourceGuard.payMul(guard, resultD, baseD);
                resultD = resultD.multiply(baseD);
            }
            // §5.1/§5.6: числитель и знаменатель нормализованного Rational взаимно просты,
            // поэтому gcd(n^k, d^k) = 1 — сокращение не может уменьшить уже превысивший
            // 4096 бит числитель/знаменатель. Досрочный отказ без дальнейших умножений.
            if (resultN.abs().bitLength() > MAX_RESULT_BITS
                    || resultD.bitLength() > MAX_RESULT_BITS) {
                throw new RationalLimitException(RationalError.RESULT_BITS_EXCEEDED,
                        "pow intermediate exceeds MAX_RESULT_BITS = " + MAX_RESULT_BITS);
            }
            ResourceGuard.payShift(guard, exp);
            exp = exp.shiftRight(1);
            ResourceGuard.payCmp(guard); // проверка продолжения цикла
            if (exp.signum() > 0) {
                ResourceGuard.payMul(guard, baseN, baseN);
                baseN = baseN.multiply(baseN);
                ResourceGuard.payMul(guard, baseD, baseD);
                baseD = baseD.multiply(baseD);
                // §5.1/§5.6: основание в квадрате уже больше 4096 бит, а оставшийся
                // показатель exp > 0. baseN и baseD взаимно просты, поэтому будущий
                // результат гарантированно превысит MAX_RESULT_BITS — сокращение
                // невозможно. Отказ до следующих умножений (без лишних BigInteger
                // и без дополнительных списаний бюджета).
                if (baseN.abs().bitLength() > MAX_RESULT_BITS
                        || baseD.bitLength() > MAX_RESULT_BITS) {
                    throw new RationalLimitException(RationalError.RESULT_BITS_EXCEEDED,
                            "pow squared base exceeds MAX_RESULT_BITS = " + MAX_RESULT_BITS);
                }
            }
        }
        ResourceGuard.payReduce(guard, resultN, resultD);
        Rational result = new Rational(resultN, resultD);
        // В контуре вычисления (guard != null) итог проверяется по MAX_RESULT_BITS;
        // прямой вызов без guard сохраняет прежнюю семантику точной арифметики.
        if (guard != null) checkNormalizedResult(result, guard);
        return result;
    }

    /**
     * Явная финальная проверка нормализованного результата по {@code MAX_RESULT_BITS}.
     * Вызывается Evaluator'ом для всех операций, порождающих Rational (§5.6).
     */
    public Rational requireResultWithinLimit() {
        return requireResultWithinLimit(null);
    }

    public Rational requireResultWithinLimit(ResourceGuard guard) {
        checkNormalizedResult(this, guard);
        return this;
    }

    /**
     * Безопасное приведение показателя к {@code long} с проверкой границы до сужения.
     * Используется Evaluator'ом для диагностики до вызова {@link #pow(BigInteger)}.
     */
    public static long requireExponent(BigInteger k) {
        Objects.requireNonNull(k);
        if (k.abs().compareTo(MAX_EXPONENT_BI) > 0) {
            throw new RationalLimitException(RationalError.EXPONENT_OUT_OF_RANGE,
                    "Exponent |k| > " + MAX_EXPONENT + " not allowed");
        }
        return k.longValue();
    }

    // ==================== Roots (§2) ====================

    /**
     * Проверка {@code a·b <= M} без переполнения (ранний стоп в boundedPow).
     * Ранний выход за {@code M} — нормальное сравнение, НЕ ресурсная ошибка.
     * Тарифицирует: C_DIV(M, b) + C_CMP.
     *
     * @param guard ResourceGuard для тарификации (может быть null)
     * @return true если a*b <= M, false если a*b > M
     */
    public static boolean boundedMultiplyCheck(BigInteger a, BigInteger b, BigInteger M, ResourceGuard guard) {
        if (a.signum() == 0 || b.signum() == 0) {
            ResourceGuard.payCmp(guard); // 0 <= M comparison
            return true;
        }
        BigInteger absA = a.abs();
        BigInteger absB = b.abs();
        BigInteger absM = M.abs();
        if (absB.signum() == 0) {
            ResourceGuard.payCmp(guard); // 0 <= M comparison
            return false;
        }
        // Check: a <= M / b  (equivalent to a*b <= M without overflow)
        ResourceGuard.payDiv(guard, absM, absB);
        BigInteger limit = absM.divide(absB);
        ResourceGuard.payCmp(guard);
        return absA.compareTo(limit) <= 0;
    }

    /**
     * Ограниченное целочисленное возведение {@code base^exponent} с ранним прекращением
     * при превышении целевого {@code target} (§2.1, п.2, §5.4).
     *
     * <p>Возвращает {@code target+1} как признак «промежуточное значение > M».
     * Это штатный результат сравнения, а НЕ resource-limit error (§2.1, п.4, §5.6).
     * Все промежуточные значения, которые участвуют в вычислении до раннего стопа,
     * не превышают {@code target} и, следовательно, укладываются в 4096 бит.
     *
     * <p>Тарификация согласно §5.4:
     * <ul>
     *   <li>Каждый шаг проверки бита показателя: C_CMP</li>
     *   <li>Проверка a·b ≤ M: C_DIV(M, b) + C_CMP</li>
     *   <li>Условное умножение (если проверка пройдена): C_MUL</li>
     *   <li>Сдвиг показателя: C_SHIFT(e) — стоимость по размеру операнда ДО сдвига</li>
     * </ul>
     *
     * @param base     основание (>= 0)
     * @param exponent показатель (>= 0, до 100)
     * @param target   целевое значение M (>= 0)
     * @param guard    ResourceGuard для тарификации (может быть null)
     * @return base^exponent если ≤ target, иначе target+1
     */
    public static BigInteger boundedPow(BigInteger base, int exponent, BigInteger target, ResourceGuard guard) {
        Objects.requireNonNull(base);
        if (exponent < 0) throw new IllegalArgumentException("Exponent must be >= 0");
        BigInteger result = ONE;
        BigInteger b = base;
        int e = exponent;
        while (e > 0) {
            ResourceGuard.payCmp(guard); // проверка бита показателя (e & 1)
            if ((e & 1) != 0) {
                // Проверка result * b <= target
                if (!boundedMultiplyCheck(result, b, target, guard)) return target.add(ONE);
                ResourceGuard.payMul(guard, result, b);
                result = result.multiply(b);
            }
            // Тарификация сдвига: стоимость по размеру операнда ДО сдвига (§5.4)
            ResourceGuard.payShift(guard, BigInteger.valueOf(e));
            e >>= 1;
            if (e > 0) {
                // Проверка b * b <= target
                if (!boundedMultiplyCheck(b, b, target, guard)) return target.add(ONE);
                ResourceGuard.payMul(guard, b, b);
                b = b.multiply(b);
            }
        }
        return result;
    }

    /**
     * Точный целый корень {@code n}-й степени: {@code floor(m^{1/n})} (Variant B, §2, §5.4).
     * Возвращает {@code Optional} корня, если {@code root^n == m}, иначе {@code empty}.
     *
     * <p>Использует бинарный поиск с {@link #boundedPow} (ранний стоп по {@code m}).
     * Все промежуточные значения <= m, поэтому укладываются в MAX_RESULT_BITS.
     *
     * <p>Тарификация согласно §5.4:
     * <ul>
     *   <li>Одноразовый C_GUARD = 2 при входе в алгоритм (для всех допустимых вызовов)</li>
     *   <li>На каждой итерации бинарного поиска:
     *     <ul>
     *       <li>mid = (lo + hi) >> 1: C_ADD(lo, hi) + C_SHIFT(mid)</li>
     *       <li>boundedPow(mid, n, m): по тарифам §5.4</li>
     *       <li>Сравнение mid^n с m: C_CMP</li>
     *       <li>Обновление границы (lo = mid+1 или hi = mid-1): C_ADD(mid, 1)</li>
     *       <li>Проверка продолжения (lo ≤ hi): C_CMP</li>
     *     </ul>
     *   </li>
     * </ul>
     *
     * @param m подкоренное выражение (>= 0)
     * @param n индекс корня (2..100)
     * @param guard ResourceGuard для тарификации (может быть null)
     * @return Optional корня (если точный), иначе empty
     * @throws IllegalArgumentException если n < 2 или n > 100
     * @throws RationalLimitException если m превышает MAX_RESULT_BITS
     */
    public static Optional<BigInteger> exactIntRoot(BigInteger m, int n, ResourceGuard guard) {
        // Проверка границ индекса корня: публичный метод не должен полагаться на вызывающего
        if (n < MIN_ROOT_INDEX || n > MAX_ROOT_INDEX) {
            throw new IllegalArgumentException(
                    "Root index n must be in [" + MIN_ROOT_INDEX + ", " + MAX_ROOT_INDEX + "]");
        }
        if (m.signum() < 0) return Optional.empty();

        // Проверка размера входного числа: не начинаем вычисления, если m > MAX_RESULT_BITS
        if (m.bitLength() > MAX_RESULT_BITS) {
            throw new RationalLimitException(RationalError.RESULT_BITS_EXCEEDED,
                    "Radicand exceeds MAX_RESULT_BITS = " + MAX_RESULT_BITS);
        }

        if (m.equals(ZERO) || m.equals(ONE)) {
            // C_GUARD начисляется для всех допустимых вызовов согласно §5.4 (включая тривиальные случаи)
            ResourceGuard.payGuard(guard);
            return Optional.of(m);
        }

        // C_GUARD = 2 — разовый вход в операцию корня
        ResourceGuard.payGuard(guard);

        BigInteger lo = ONE, hi = m;
        while (lo.compareTo(hi) <= 0) {
            // mid = (lo + hi) >> 1
            ResourceGuard.payAdd(guard, lo, hi);
            BigInteger mid = lo.add(hi).shiftRight(1);
            // C_SHIFT(mid) — стоимость по размеру результата сдвига (§5.4, п.1: C_SHIFT(mid))
            ResourceGuard.payShift(guard, mid);

            // boundedPow(mid, n, m)
            BigInteger power = boundedPow(mid, n, m, guard);

            // Сравнение mid^n с m
            ResourceGuard.payCmp(guard);
            int cmp = power.compareTo(m);
            if (cmp == 0) {
                return Optional.of(mid);
            } else if (cmp < 0) {
                // lo = mid + 1
                ResourceGuard.payAdd(guard, mid, ONE);
                lo = mid.add(ONE);
            } else {
                // hi = mid - 1
                ResourceGuard.payAdd(guard, mid, ONE); // cost same for mid - 1
                hi = mid.subtract(ONE);
            }
            // Проверка продолжения цикла (lo <= hi)
            ResourceGuard.payCmp(guard);
        }
        return Optional.empty();
    }

    // Backward compatibility
    public static Optional<BigInteger> exactIntRoot(BigInteger m, int n) {
        return exactIntRoot(m, n, null);
    }

    // ==================== Comparison ====================

    /**
     * Перекрёстное умножение для проверки математической эквивалентности.
     * Не использует double/float/epsilon.
     */
    public boolean valueEquals(Rational other) {
        Objects.requireNonNull(other);
        ResourceGuard.payMul(null, numerator, other.denominator);
        ResourceGuard.payMul(null, other.numerator, denominator);
        return numerator.multiply(other.denominator).equals(other.numerator.multiply(denominator));
    }

    public int compareTo(Rational other) {
        Objects.requireNonNull(other);
        ResourceGuard.payMul(null, numerator, other.denominator);
        ResourceGuard.payMul(null, other.numerator, denominator);
        return numerator.multiply(other.denominator).compareTo(other.numerator.multiply(denominator));
    }

    // ==================== Normalization check ====================

    private static void checkNormalizedResult(Rational result, ResourceGuard guard) {
        if (result.numerator.abs().bitLength() > MAX_RESULT_BITS
                || result.denominator.bitLength() > MAX_RESULT_BITS) {
            throw new RationalLimitException(RationalError.RESULT_BITS_EXCEEDED,
                    "Normalized result exceeds MAX_RESULT_BITS = " + MAX_RESULT_BITS);
        }
        if (guard != null) {
            // промежуточные произведения add/mul/div уже проверены в самих операциях по MAX_TEMP_BITS;
            // здесь только финальная проверка результата.
        }
    }

    // ==================== Error types ====================

    public enum RationalError {
        EXPONENT_OUT_OF_RANGE,
        ZERO_POWER_ZERO,
        ZERO_NEGATIVE_POWER,
        RESULT_BITS_EXCEEDED,
        TEMP_BITS_EXCEEDED,
        DIVISION_BY_ZERO
    }

    public static class RationalLimitException extends RuntimeException {
        private final RationalError error;

        public RationalLimitException(RationalError error, String message) {
            super(message);
            this.error = error;
        }

        public RationalError getError() {
            return error;
        }
    }

    // ==================== toString / equals / hashCode ====================

    @Override
    public String toString() {
        if (denominator.equals(ONE)) {
            return numerator.toString();
        }
        return numerator + "/" + denominator;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Rational)) return false;
        Rational that = (Rational) o;
        return numerator.equals(that.numerator) && denominator.equals(that.denominator);
    }

    @Override
    public int hashCode() {
        return Objects.hash(numerator, denominator);
    }
}
