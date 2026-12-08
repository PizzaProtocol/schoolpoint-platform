package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.math.BigInteger;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;

/**
 * Тесты точной рациональной арифметики {@link Rational}.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Создание и нормализацию рациональных чисел</li>
 *   <li>Обработку отрицательных значений и знака</li>
 *   <li>Нормализацию нуля</li>
 *   <li>Все арифметические операции: сложение, вычитание, умножение, деление</li>
 *   <li>Сравнение (структурное и математическое)</li>
 *   <li>Отсутствие ошибок округления (использование только BigInteger)</li>
 * </ul>
 */
class RationalTest {

    // Local test helper: builds Rational via Rational.of(BigInteger, BigInteger)
    // Does NOT call Rational.parse - logic is purely in test code
    private static Rational q(String s) {
        String str = s.trim();
        int slashIndex = str.indexOf('/');
        if (slashIndex >= 0) {
            String numStr = str.substring(0, slashIndex).trim();
            String denStr = str.substring(slashIndex + 1).trim();
            return Rational.of(new BigInteger(numStr), new BigInteger(denStr));
        }
        int dotIndex = str.indexOf('.');
        if (dotIndex >= 0) {
            String intPart = str.substring(0, dotIndex);
            String fracPart = str.substring(dotIndex + 1);
            String numStr = intPart + fracPart;
            BigInteger num = new BigInteger(numStr);
            BigInteger den = BigInteger.TEN.pow(fracPart.length());
            return Rational.of(num, den);
        }
        return Rational.of(new BigInteger(str));
    }

    // ==================== Создание и нормализация ====================

    @Test
    void create_withPositiveDenominator_normalizesSign() {
        Rational r = Rational.of(BigInteger.valueOf(3), BigInteger.valueOf(-4));
        assertEquals(BigInteger.valueOf(-3), r.getNumerator());
        assertEquals(BigInteger.valueOf(4), r.getDenominator());
    }

    @Test
    void create_withNegativeNumeratorAndDenominator_normalizesSign() {
        Rational r = Rational.of(BigInteger.valueOf(-3), BigInteger.valueOf(-4));
        assertEquals(BigInteger.valueOf(3), r.getNumerator());
        assertEquals(BigInteger.valueOf(4), r.getDenominator());
    }

    @Test
    void create_withZeroNumerator_normalizesToZero() {
        Rational r = Rational.of(BigInteger.ZERO, BigInteger.valueOf(5));
        assertEquals(BigInteger.ZERO, r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
        assertTrue(r.isZero());
    }

    @Test
    void create_withZeroDenominator_throwsException() {
        assertThrows(IllegalArgumentException.class,
                () -> Rational.of(BigInteger.ONE, BigInteger.ZERO));
    }

    @Test
    void create_reducesFraction() {
        Rational r = Rational.of(BigInteger.valueOf(15), BigInteger.valueOf(10));
        assertEquals(BigInteger.valueOf(3), r.getNumerator());
        assertEquals(BigInteger.valueOf(2), r.getDenominator());
    }

    @Test
    void create_reducesNegativeFraction() {
        Rational r = Rational.of(BigInteger.valueOf(-15), BigInteger.valueOf(10));
        assertEquals(BigInteger.valueOf(-3), r.getNumerator());
        assertEquals(BigInteger.valueOf(2), r.getDenominator());
    }

    @Test
    void create_integer_becomesDenominatorOne() {
        Rational r = Rational.of(BigInteger.valueOf(5), BigInteger.ONE);
        assertEquals(BigInteger.valueOf(5), r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
        assertTrue(r.isInteger());
    }

    @Test
    void of_integer_createsCorrectRational() {
        Rational r = Rational.of(BigInteger.valueOf(42));
        assertEquals(BigInteger.valueOf(42), r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
    }

    @Test
    void of_long_createsCorrectRational() {
        Rational r = Rational.of(-7L);
        assertEquals(BigInteger.valueOf(-7), r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
    }

    // ==================== Парсинг из строки ====================

    @Test
    void parse_integer() {
        Rational r = q("42");
        assertEquals(BigInteger.valueOf(42), r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
    }

    @Test
    void parse_negativeInteger() {
        Rational r = q("-7");
        assertEquals(BigInteger.valueOf(-7), r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
    }

    @Test
    void parse_zero() {
        Rational r = q("0");
        assertEquals(BigInteger.ZERO, r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
    }

    @Test
    void parse_fraction() {
        Rational r = q("3/4");
        assertEquals(BigInteger.valueOf(3), r.getNumerator());
        assertEquals(BigInteger.valueOf(4), r.getDenominator());
    }

    @Test
    void parse_negativeFraction() {
        Rational r = q("-3/4");
        assertEquals(BigInteger.valueOf(-3), r.getNumerator());
        assertEquals(BigInteger.valueOf(4), r.getDenominator());
    }

    @Test
    void parse_fractionWithNegativeDenominator_normalizes() {
        Rational r = q("3/-4");
        assertEquals(BigInteger.valueOf(-3), r.getNumerator());
        assertEquals(BigInteger.valueOf(4), r.getDenominator());
    }

    @Test
    void parse_negativeFractionWithNegativeDenominator_becomesPositive() {
        Rational r = q("-3/-4");
        assertEquals(BigInteger.valueOf(3), r.getNumerator());
        assertEquals(BigInteger.valueOf(4), r.getDenominator());
    }

    @Test
    void parse_decimal_exactConversion() {
        Rational r = q("1.5");
        // 1.5 = 15/10 = 3/2 after reduction
        assertEquals(BigInteger.valueOf(3), r.getNumerator());
        assertEquals(BigInteger.valueOf(2), r.getDenominator());
    }

    @Test
    void parse_decimal_reduces() {
        Rational r = q("0.5");
        assertEquals(BigInteger.ONE, r.getNumerator());
        assertEquals(BigInteger.valueOf(2), r.getDenominator());
    }

    @Test
    void parse_negativeDecimal() {
        Rational r = q("-0.5");
        assertEquals(BigInteger.valueOf(-1), r.getNumerator());
        assertEquals(BigInteger.valueOf(2), r.getDenominator());
    }

    @Test
    void parse_decimalWithManyDigits() {
        Rational r = q("0.125");
        assertEquals(BigInteger.ONE, r.getNumerator());
        assertEquals(BigInteger.valueOf(8), r.getDenominator());
    }

    @Test
    void parse_invalidFormat_throwsException() {
        assertThrows(Exception.class, () -> q(""));
        assertThrows(Exception.class, () -> q(" "));
        assertThrows(Exception.class, () -> q("/"));
        assertThrows(Exception.class, () -> q("1/"));
        assertThrows(Exception.class, () -> q("/2"));
        assertThrows(Exception.class, () -> q("1.2.3"));
        assertThrows(Exception.class, () -> q("abc"));
        assertThrows(Exception.class, () -> q("1/0"));
        // "01/2" is valid for fractions (leading zeros only checked for decimals)
        Rational r = q("01/2");
        assertEquals(BigInteger.ONE, r.getNumerator());
        assertEquals(BigInteger.valueOf(2), r.getDenominator());
    }

    // ==================== Арифметические операции ====================

    @ParameterizedTest
    @MethodSource("additionCases")
    void add_exactArithmetic(Rational a, Rational b, Rational expected) {
        assertEquals(expected, a.add(b, new ResourceGuard()));
    }

    static Stream<Arguments> additionCases() {
        return Stream.of(
                Arguments.of(Rational.of(1), Rational.of(2), Rational.of(3)),
                Arguments.of(q("1/2"), q("1/3"), q("5/6")),
                Arguments.of(q("1/2"), q("-1/2"), Rational.of(0)),
                Arguments.of(q("-1/2"), q("-1/3"), q("-5/6"))
        );
    }

    @ParameterizedTest
    @MethodSource("subtractionCases")
    void subtract_exactArithmetic(Rational a, Rational b, Rational expected) {
        assertEquals(expected, a.subtract(b, new ResourceGuard()));
    }

    static Stream<Arguments> subtractionCases() {
        return Stream.of(
                Arguments.of(Rational.of(5), Rational.of(3), Rational.of(2)),
                Arguments.of(q("1/2"), q("1/3"), q("1/6")),
                Arguments.of(q("1/2"), q("1/2"), Rational.of(0)),
                Arguments.of(q("-1/2"), q("1/3"), q("-5/6"))
        );
    }

    @ParameterizedTest
    @MethodSource("multiplicationCases")
    void multiply_exactArithmetic(Rational a, Rational b, Rational expected) {
        assertEquals(expected, a.multiply(b, new ResourceGuard()));
    }

    static Stream<Arguments> multiplicationCases() {
        return Stream.of(
                Arguments.of(Rational.of(2), Rational.of(3), Rational.of(6)),
                Arguments.of(q("1/2"), q("3/4"), q("3/8")),
                Arguments.of(q("2/3"), q("3/4"), q("1/2")), // 6/12 = 1/2
                Arguments.of(q("-1/2"), q("3/4"), q("-3/8")),
                Arguments.of(q("-1/2"), q("-3/4"), q("3/8"))
        );
    }

    @ParameterizedTest
    @MethodSource("divisionCases")
    void divide_exactArithmetic(Rational a, Rational b, Rational expected) {
        assertEquals(expected, a.divide(b, new ResourceGuard()));
    }

    static Stream<Arguments> divisionCases() {
        return Stream.of(
                Arguments.of(Rational.of(6), Rational.of(3), Rational.of(2)),
                Arguments.of(q("1/2"), q("3/4"), q("2/3")),
                Arguments.of(q("1/2"), q("1/4"), Rational.of(2)),
                Arguments.of(q("-1/2"), q("3/4"), q("-2/3"))
        );
    }

    @Test
    void divide_byZero_throwsException() {
        Rational r = Rational.of(1);
        assertThrows(ArithmeticException.class, () -> r.divide(Rational.of(0), new ResourceGuard()));
    }

    @Test
    void negate_changesSign() {
        Rational r = q("3/4");
        Rational neg = r.negate();
        assertEquals(BigInteger.valueOf(-3), neg.getNumerator());
        assertEquals(BigInteger.valueOf(4), neg.getDenominator());
    }

    @Test
    void reciprocal_swapsNumeratorAndDenominator() {
        Rational r = q("3/4");
        Rational rec = r.reciprocal();
        assertEquals(BigInteger.valueOf(4), rec.getNumerator());
        assertEquals(BigInteger.valueOf(3), rec.getDenominator());
    }

    @Test
    void reciprocal_ofZero_throwsException() {
        assertThrows(ArithmeticException.class, () -> Rational.of(0).reciprocal());
    }

    // ==================== Сравнение ====================

    @Test
    void equals_isValueEquals() {
        // Rational.equals() uses valueEquals (mathematical equality), not structural
        Rational r1 = q("3/4");
        Rational r2 = q("3/4");
        Rational r3 = q("6/8"); // mathematically equal

        assertEquals(r1, r2);
        assertEquals(r1, r3); // equals() uses valueEquals
    }

    @Test
    void valueEquals_mathematicalEquality() {
        Rational r1 = q("3/4");
        Rational r2 = q("6/8");
        Rational r3 = q("9/12");
        Rational r4 = q("1/2");

        assertTrue(r1.valueEquals(r2));
        assertTrue(r1.valueEquals(r3));
        assertFalse(r1.valueEquals(r4));
    }

    @ParameterizedTest
    @MethodSource("comparisonCases")
    void compareTo_correctOrdering(Rational a, Rational b, int expectedSign) {
        int result = a.compareTo(b);
        assertEquals(Integer.signum(expectedSign), Integer.signum(result),
                "Expected %s %s %s, got compareTo = %d".formatted(a, 
                        expectedSign < 0 ? "<" : expectedSign > 0 ? ">" : "==", b, result));
    }

    static Stream<Arguments> comparisonCases() {
        return Stream.of(
                Arguments.of(Rational.of(1), Rational.of(2), -1),
                Arguments.of(Rational.of(2), Rational.of(1), 1),
                Arguments.of(Rational.of(3), Rational.of(3), 0),
                Arguments.of(q("1/2"), q("1/3"), 1),
                Arguments.of(q("1/3"), q("1/2"), -1),
                Arguments.of(q("-1/2"), Rational.of(0), -1),
                Arguments.of(Rational.of(0), q("-1/2"), 1)
        );
    }

    // ==================== toString ====================

    @ParameterizedTest
    @MethodSource("toStringCases")
    void toString_canonicalForm(Rational r, String expected) {
        assertEquals(expected, r.toString());
    }

    static Stream<Arguments> toStringCases() {
        return Stream.of(
                Arguments.of(Rational.of(0), "0"),
                Arguments.of(Rational.of(42), "42"),
                Arguments.of(Rational.of(-7), "-7"),
                Arguments.of(q("3/2"), "3/2"),
                Arguments.of(q("-3/2"), "-3/2"),
                Arguments.of(q("6/4"), "3/2") // reduced
        );
    }

    // ==================== Свойства инвариантов ====================

    @Test
    void invariant_denominatorAlwaysPositive() {
        for (int n = -10; n <= 10; n++) {
            for (int d = -10; d <= 10; d++) {
                if (d == 0) continue;
                Rational r = Rational.of(BigInteger.valueOf(n), BigInteger.valueOf(d));
                assertTrue(r.getDenominator().signum() > 0,
                        "Denominator must be positive: " + r);
            }
        }
    }

    @Test
    void invariant_signInNumerator() {
        // 3/-4 → -3/4
        Rational r1 = q("3/-4");
        assertEquals(BigInteger.valueOf(-3), r1.getNumerator());
        assertEquals(BigInteger.valueOf(4), r1.getDenominator());

        // -3/4 → -3/4
        Rational r2 = q("-3/4");
        assertEquals(r1, r2);

        // -3/-4 → 3/4 (positive)
        Rational r3 = q("-3/-4");
        assertEquals(BigInteger.valueOf(3), r3.getNumerator());
        assertEquals(BigInteger.valueOf(4), r3.getDenominator());
        assertNotEquals(r1, r3); // different signs
    }

    @Test
    void invariant_gcdIsOne() {
        for (int n = -20; n <= 20; n++) {
            for (int d = 1; d <= 20; d++) {
                Rational r = Rational.of(BigInteger.valueOf(n), BigInteger.valueOf(d));
                BigInteger gcd = r.getNumerator().abs().gcd(r.getDenominator());
                assertEquals(BigInteger.ONE, gcd,
                        "GCD must be 1: " + r + " (n=" + n + ", d=" + d + ")");
            }
        }
    }

    @Test
    void invariant_zeroNormalized() {
        Rational r = Rational.of(BigInteger.ZERO, BigInteger.valueOf(999));
        assertEquals(BigInteger.ZERO, r.getNumerator());
        assertEquals(BigInteger.ONE, r.getDenominator());
    }

    // ==================== Отсутствие потери точности ====================

    @Test
    void largeNumbers_noPrecisionLoss() {
        BigInteger largeN = new BigInteger("12345678901234567890");
        BigInteger largeD = new BigInteger("98765432109876543210");
        Rational r = Rational.of(largeN, largeD);
        
        // Проверяем, что сокращение работает корректно с большими числами
        BigInteger gcd = largeN.gcd(largeD);
        BigInteger expectedN = largeN.divide(gcd);
        BigInteger expectedD = largeD.divide(gcd);
        
        assertEquals(expectedN, r.getNumerator());
        assertEquals(expectedD, r.getDenominator());
    }

    @Test
    void repeatedOperations_noPrecisionLoss() {
        Rational r = Rational.of(1);
        for (int i = 2; i <= 20; i++) {
            r = r.add(Rational.of(1).divide(Rational.of(i), new ResourceGuard()), new ResourceGuard());
        }
        // 1 + 1/2 + 1/3 + ... + 1/20 = 55835135/15519504
        assertEquals(new BigInteger("55835135"), r.getNumerator());
        assertEquals(new BigInteger("15519504"), r.getDenominator());
    }
}
