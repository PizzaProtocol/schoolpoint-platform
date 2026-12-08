package ru.ildar.schoolpoint.assessment.application.validation.expression;

import java.math.BigInteger;

/**
 * Resource Guard для отслеживания потребления cost units при вычислении математических выражений.
 * 
 * <p>Одиночный детерминированный счётчик на всё вычисление выражения.
 * Используется для предотвращения DoS-атак через сложные выражения.
 */
public final class ResourceGuard {
    
    public static final long MAX_AST_BUDGET = 5_250_000_000L;
    public static final int MAX_RESULT_BITS = 4096;
    public static final int MAX_TEMP_BITS = 8193;
    public static final int MAX_EXPONENT = 4096;
    public static final int MAX_ROOT_INDEX = 100;
    public static final int MIN_ROOT_INDEX = 2;
    
    private long remainingBudget;
    private long totalConsumed;
    
    public ResourceGuard() {
        this.remainingBudget = MAX_AST_BUDGET;
        this.totalConsumed = 0;
    }
    
    /**
     * Создаёт новый ResourceGuard с заданным бюджетом (для тестов).
     */
    public ResourceGuard(long budget) {
        if (budget < 0) {
            throw new IllegalArgumentException("Budget cannot be negative");
        }
        this.remainingBudget = budget;
        this.totalConsumed = 0;
    }
    
    /**
     * Списывает стоимость операции из бюджета.
     * 
     * @param cost стоимость в cost units
     * @throws ResourceExhaustedException если бюджет исчерпан
     */
    public void consume(long cost) {
        if (cost < 0) {
            throw new IllegalArgumentException("Cost cannot be negative");
        }
        if (remainingBudget < cost) {
            throw new ResourceExhaustedException(
                "AST budget exhausted: required " + cost + ", remaining " + remainingBudget);
        }
        remainingBudget -= cost;
        totalConsumed += cost;
    }
    

    // ==================== Тарифы cost units (§5.2) ====================

    /**
     * {@code L(x) = ceil(bits(x)/64)}, {@code L(0) = 0}.
     * Целочисленно, без double/float/epsilon.
     */
    public static int L(BigInteger x) {
        if (x == null) return 0;
        int bits = x.abs().bitLength();
        return bits == 0 ? 0 : (bits + 63) / 64;
    }

    /** {@code C_CMP = 1}. */
    public static long cCmp() { return 1L; }

    /** {@code C_GUARD = 2}. */
    public static long cGuard() { return 2L; }

    /** {@code C_ADD(a,b) = 1 + max(L(a), L(b))}. */
    public static long cAdd(BigInteger a, BigInteger b) {
        return 1L + Math.max(L(a), L(b));
    }

    /** {@code C_MUL(a,b) = 1 + L(a) * L(b)}. */
    public static long cMul(BigInteger a, BigInteger b) {
        return 1L + (long) L(a) * L(b);
    }

    /** {@code C_DIV(a,b) = 1 + L(a) * L(b)}. */
    public static long cDiv(BigInteger a, BigInteger b) {
        return 1L + (long) L(a) * L(b);
    }

    /** {@code C_GCD(a,b) = 1} при нулевом аргументе, иначе {@code 1 + min(L)*max(L)}. */
    public static long cGcd(BigInteger a, BigInteger b) {
        if (a == null || b == null || a.signum() == 0 || b.signum() == 0) return 1L;
        int la = L(a), lb = L(b);
        return 1L + (long) Math.min(la, lb) * Math.max(la, lb);
    }

    /** {@code C_REDUCE(n,d) = C_GCD(|n|,d) + C_DIV(|n|,g) + C_DIV(d,g) + 1}. */
    public static long cReduce(BigInteger n, BigInteger d) {
        BigInteger absN = n == null ? BigInteger.ZERO : n.abs();
        BigInteger g = absN.gcd(d);
        return cGcd(absN, d) + cDiv(absN, g) + cDiv(d, g) + 1L;
    }

    /** {@code C_SHIFT(x) = 1 + L(x)}. */
    public static long cShift(BigInteger x) { return 1L + L(x); }

    // Тарификация в переданный счётчик (null = обратная совместимость без бюджета)

    public static void payCmp(ResourceGuard g) { if (g != null) g.consume(1L); }
    public static void payGuard(ResourceGuard g) { if (g != null) g.consume(2L); }
    public static void payAdd(ResourceGuard g, BigInteger a, BigInteger b) { if (g != null) g.consume(cAdd(a, b)); }
    public static void payMul(ResourceGuard g, BigInteger a, BigInteger b) { if (g != null) g.consume(cMul(a, b)); }
    public static void payDiv(ResourceGuard g, BigInteger a, BigInteger b) { if (g != null) g.consume(cDiv(a, b)); }
    public static void payGcd(ResourceGuard g, BigInteger a, BigInteger b) { if (g != null) g.consume(cGcd(a, b)); }
    public static void payReduce(ResourceGuard g, BigInteger n, BigInteger d) { if (g != null) g.consume(cReduce(n, d)); }
    public static void payShift(ResourceGuard g, BigInteger x) { if (g != null) g.consume(cShift(x)); }

    /**
     * Проверяет, достаточно ли бюджета для операции, без списания.
     */
    public boolean canAfford(long cost) {
        if (cost < 0) {
            throw new IllegalArgumentException("Cost cannot be negative");
        }
        return remainingBudget >= cost;
    }
    
    /**
     * Возвращает оставшийся бюджет.
     */
    public long getRemainingBudget() {
        return remainingBudget;
    }
    
    /**
     * Возвращает общую израсходованную стоимость.
     */
    public long getTotalConsumed() {
        return totalConsumed;
    }
    
    /**
     * Проверяет битность значения против лимита.
     * 
     * @param value значение для проверки
     * @param limit лимит битности
     * @return true если битность <= limit
     */
    public static boolean checkBitLength(BigInteger value, int limit) {
        // BigInteger.bitLength() отрицательных чисел считает дополнительный код;
        // фактическая разрядность — по абсолютному значению (как в L(x), §5.1).
        return value.abs().bitLength() <= limit;
    }
    
    /**
     * Результат трёхчастной предварительной проверки границы разрядности (§5.1).
     */
    public enum BoundCheck {
        /** Нижняя оценка превышает лимит — гарантированный отказ без вычисления. */
        EXCEEDS,
        /** Верхняя оценка не превышает лимит — вычисление безопасно. */
        SAFE,
        /** {@code lo <= LIMIT < hi} — требуется ограниченное точное вычисление с проверкой факта. */
        AMBIGUOUS
    }

    /**
     * Трёхчастная классификация границы по нижней {@code lo} и верхней {@code hi}
     * оценкам битности (§5.1 спецификации math-core-extension-v1).
     *
     * <p>Верхняя оценка сама по себе НЕ является причиной отказа: случай
     * {@code AMBIGUOUS} требует ограниченного точного вычисления с проверкой
     * фактической битности.
     *
     * @param lo нижняя оценка битности (>= 0)
     * @param hi верхняя оценка битности (>= lo)
     * @param limit предел битности
     * @return одна из трёх категорий
     */
    public static BoundCheck classifyBound(int lo, int hi, int limit) {
        if (lo < 0 || hi < lo || limit < 0) {
            throw new IllegalArgumentException(
                    "Invalid bound: lo=" + lo + ", hi=" + hi + ", limit=" + limit);
        }
        if (lo > limit) return BoundCheck.EXCEEDS;
        if (hi <= limit) return BoundCheck.SAFE;
        return BoundCheck.AMBIGUOUS;
    }

    /**
     * Проверяет разрядность результата.
     */
    public static void checkResultBits(BigInteger numerator, BigInteger denominator) {
        if (!checkBitLength(numerator, MAX_RESULT_BITS) || 
            !checkBitLength(denominator, MAX_RESULT_BITS)) {
            throw new ArithmeticException("Result exceeds MAX_RESULT_BITS = " + MAX_RESULT_BITS);
        }
    }
    
    /**
     * Проверяет временную разрядность.
     */
    public static void checkTempBits(BigInteger value) {
        if (!checkBitLength(value, MAX_TEMP_BITS)) {
            throw new ArithmeticException("Temporary value exceeds MAX_TEMP_BITS = " + MAX_TEMP_BITS);
        }
    }
    
    /**
     * Проверяет показатель степени.
     */
    public static void checkExponent(long k) {
        if (k < -MAX_EXPONENT || k > MAX_EXPONENT) {
            throw new ArithmeticException("Exponent |k| > " + MAX_EXPONENT + " not allowed");
        }
    }
    
    /**
     * Проверяет индекс корня.
     */
    public static void checkRootIndex(int n) {
        if (n < MIN_ROOT_INDEX || n > MAX_ROOT_INDEX) {
            throw new IllegalArgumentException("Root index n must be in [" + MIN_ROOT_INDEX + ", " + MAX_ROOT_INDEX + "]");
        }
    }
    
    /**
     * Исключение при исчерпании ресурсов.
     */
    public static class ResourceExhaustedException extends RuntimeException {
        public ResourceExhaustedException(String message) {
            super(message);
        }
    }
}
