package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.math.BigInteger;
import java.util.stream.Stream;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Evaluator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты T5: канонический Вариант B, инварианты Rational, лимиты разрядности,
 * проценты и степенная арифметика (math-core-extension-v1 §§1.2, 5.1–5.2, 5.6–5.7).
 */
class RationalVariantBTest {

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

    // ==================== Инварианты нормализованного Rational ====================

    @ParameterizedTest
    @MethodSource("invariantCases")
    void invariant_normalizedAfterOperation(Rational a, Rational b, Operation op) {
        Rational result = op.apply(a, b, new ResourceGuard());
        assertInvariants(result);
    }

    private enum Operation {
        ADD { Rational apply(Rational a, Rational b, ResourceGuard guard) { return a.add(b, guard); } },
        SUBTRACT { Rational apply(Rational a, Rational b, ResourceGuard guard) { return a.subtract(b, guard); } },
        MULTIPLY { Rational apply(Rational a, Rational b, ResourceGuard guard) { return a.multiply(b, guard); } },
        DIVIDE { Rational apply(Rational a, Rational b, ResourceGuard guard) { return a.divide(b, guard); } };

        abstract Rational apply(Rational a, Rational b, ResourceGuard guard);
    }

    static Stream<Arguments> invariantCases() {
        return Stream.of(
                Arguments.of(q("6/8"), q("10/12"), Operation.MULTIPLY),
                Arguments.of(q("2/3"), q("3/4"), Operation.MULTIPLY),
                Arguments.of(q("1/2"), q("1/3"), Operation.ADD),
                Arguments.of(q("5/6"), q("1/3"), Operation.SUBTRACT),
                Arguments.of(q("2/3"), q("4/9"), Operation.DIVIDE)
        );
    }

    private static void assertInvariants(Rational r) {
        assertTrue(r.getDenominator().signum() > 0, "d > 0: " + r);
        assertEquals(BigInteger.ONE, r.getNumerator().abs().gcd(r.getDenominator()),
                "gcd(|n|, d) = 1: " + r);
        if (r.isZero()) {
            assertEquals(BigInteger.ONE, r.getDenominator(), "zero must be 0/1: " + r);
        }
    }

    @Test
    void invariant_negativeDenominatorNormalized() {
        Rational r = Rational.of(BigInteger.valueOf(6), BigInteger.valueOf(-8));
        assertEquals(q("-3/4"), r);
        assertInvariants(r);
    }

    // ==================== Вариант B: перекрёстное сокращение ====================

    @Test
    void variantB_multiply_mutuallyCancellingFractions() {
        // g1 = gcd(2,4)=2, g2 = gcd(3,3)=3 → P=1, Q=2 → 1/2
        assertEquals(q("1/2"), q("2/3").multiply(q("3/4"), new ResourceGuard()));
    }

    @Test
    void variantB_multiply_noCancellation() {
        assertEquals(q("3/8"), q("1/2").multiply(q("3/4"), new ResourceGuard()));
    }

    @Test
    void variantB_divide_mutuallyCancellingFractions() {
        // 2/3 ÷ 4/9 = 2/3 · 9/4 = 3/2
        assertEquals(q("3/2"), q("2/3").divide(q("4/9"), new ResourceGuard()));
    }

    @Test
    void variantB_divide_negativeDivisor_signInNumerator() {
        assertEquals(q("-3/2"), q("2/3").divide(q("-4/9"), new ResourceGuard()));
    }

    @Test
    void variantB_multiply_largeCancellingValues() {
        // p = 2^2048-1: r/r укладывается в 1 unit-порядок после сокращения
        BigInteger r = BigInteger.ONE.shiftLeft(2048).subtract(BigInteger.ONE);
        Rational value = Rational.of(r, BigInteger.ONE);
        assertEquals(Rational.of(1), value.divide(value, new ResourceGuard()));
    }

    @Test
    void variantB_add_usesCommonDenominatorGcd() {
        assertEquals(q("5/6"), q("1/2").add(q("1/3"), new ResourceGuard()));
        assertInvariants(q("1/2").add(q("1/3"), new ResourceGuard()));
    }

    // ==================== Проценты с предварительным gcd ====================

    @ParameterizedTest
    @org.junit.jupiter.api.Disabled("инфиксный % вне контракта, ожидает правки §5.2 и Evaluator")
    @MethodSource("percentCases")
    void percent_preGcd_correct(Rational p, Rational q, Rational expected) {
        // Тело теста закомментировано, так как API percentOf() не существует в production.
        // assertEquals(expected, p.percentOf(q));
        // assertInvariants(p.percentOf(q));
    }

    static Stream<Arguments> percentCases() {
        return Stream.of(
                Arguments.of(Rational.of(50), Rational.of(200), Rational.of(100)),
                Arguments.of(Rational.of(50), Rational.of(-20), Rational.of(-10)),
                Arguments.of(Rational.of(25), Rational.of(4), Rational.of(1)),
                Arguments.of(q("1/2"), Rational.of(50), q("1/4")),
                Arguments.of(Rational.of(0), Rational.of(100), Rational.of(0))
        );
    }

    @Test
    void percent_postfix_dividesByHundred() throws Exception {
        // Постфиксный %: "50%" = 50/100 = 1/2
        // Вычисляем через AST (Lexer → Parser → Evaluator), а не через несуществующий Rational.percent()
        assertEquals(q("1/2"), evaluate("50%"));
        assertEquals(q("1/200"), evaluate("1/2%"));
        assertEquals(Rational.of(0), evaluate("0%"));
    }

    private static Rational evaluate(String input) throws Exception {
        AstNode ast = new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
        return Evaluator.evaluate(ast);
    }

    // ==================== Степени: границы и специальные случаи ====================

    @Test
    void pow_exponent4096_allowed() {
        assertEquals(Rational.of(1), Rational.of(1).pow(BigInteger.valueOf(4096)));
        assertEquals(Rational.of(1), Rational.of(1).pow(BigInteger.valueOf(-4096)));
    }

    @Test
    void pow_exponent4097_rejected() {
        assertLimitError(() -> Rational.of(1).pow(BigInteger.valueOf(4097)),
                Rational.RationalError.EXPONENT_OUT_OF_RANGE);
        assertLimitError(() -> Rational.of(1).pow(BigInteger.valueOf(-4097)),
                Rational.RationalError.EXPONENT_OUT_OF_RANGE);
    }

    @Test
    void pow_hugeExponent_noHiddenNarrowingOverflow() {
        // 2^1000 — огромное число; если бы сужение к long шло до проверки,
        // оно могло бы «превратиться» в допустимый k. Проверка до сужения обязательна.
        BigInteger huge = BigInteger.TEN.pow(100);
        assertLimitError(() -> Rational.of(2).pow(huge),
                Rational.RationalError.EXPONENT_OUT_OF_RANGE);
        assertLimitError(() -> Rational.of(2).pow(huge.negate()),
                Rational.RationalError.EXPONENT_OUT_OF_RANGE);
        // requireExponent тоже не должен молча сужать
        assertLimitError(() -> Rational.requireExponent(huge),
                Rational.RationalError.EXPONENT_OUT_OF_RANGE);
    }

    @Test
    void pow_zeroToZero_isUndefined() {
        assertLimitError(() -> Rational.of(0).pow(0), Rational.RationalError.ZERO_POWER_ZERO);
    }

    @Test
    void pow_zeroToNegative_isUndefined() {
        assertLimitError(() -> Rational.of(0).pow(-1), Rational.RationalError.ZERO_NEGATIVE_POWER);
    }

    @Test
    void pow_zeroToPositive_isZero() {
        assertEquals(Rational.of(0), Rational.of(0).pow(5));
    }

    @Test
    void pow_negativeExponent_matchesReciprocal() {
        assertEquals(q("1/8"), Rational.of(2).pow(-3, new ResourceGuard()));
        assertEquals(q("8"), q("1/2").pow(-3, new ResourceGuard()));
    }

    // ==================== Лимиты разрядности ====================

    @Test
    void classifyBound_threePartLogic() {
        assertEquals(ResourceGuard.BoundCheck.SAFE,
                ResourceGuard.classifyBound(4096, 4096, Rational.MAX_RESULT_BITS));
        assertEquals(ResourceGuard.BoundCheck.EXCEEDS,
                ResourceGuard.classifyBound(4097, 9000, Rational.MAX_RESULT_BITS));
        assertEquals(ResourceGuard.BoundCheck.AMBIGUOUS,
                ResourceGuard.classifyBound(2048, 8194, Rational.MAX_TEMP_BITS));
    }

    @Test
    void resultBits_normalizedResultChecked() {
        // 2^4097 бы дал 4098 бит; explicit requireResultWithinLimit должен отказать
        Rational huge = Rational.of(BigInteger.ONE.shiftLeft(4096)); // 4097 бит
        assertLimitError(huge::requireResultWithinLimit,
                Rational.RationalError.RESULT_BITS_EXCEEDED);
    }

    @Test
    void resultBits_withinLimitPasses() {
        Rational r = Rational.of(BigInteger.ONE.shiftLeft(2048));
        assertSame(r, r.requireResultWithinLimit());
    }

    @Test
    void tempBits_ambiguousBound_exactCheck() {
        // Сложение двух 8193-битных чисел даёт 8194 бита > MAX_TEMP_BITS.
        // Проверка lo/hi/classifyBound при этом проходит (каждый операнд = 8193 бит),
        // отказ — по ФАКТИЧЕСКОЙ битности суммы, не по верхней оценке.
        BigInteger big = BigInteger.ONE.shiftLeft(8192);
        Rational a = Rational.of(big, BigInteger.ONE);
        assertLimitError(() -> a.add(a, new ResourceGuard()), Rational.RationalError.TEMP_BITS_EXCEEDED);
    }

    @Test
    void tempBits_safeBound_succeeds() {
        // 2048 бит × 2048 бит = 4096 бит <= 8193
        BigInteger a = BigInteger.ONE.shiftLeft(2047);
        BigInteger b = BigInteger.ONE.shiftLeft(2047);
        assertEquals(Rational.of(a.multiply(b)),
                Rational.of(a, BigInteger.ONE).multiply(Rational.of(b, BigInteger.ONE)));
    }

    // ==================== Evaluator-контракт ====================

    @Test
    void evaluator_mapsRationalLimitToEvaluationException() throws Exception {
        // 2^4096 -> результат 4097 бит -> RESULT_BITS_EXCEEDED (§5.6)
        EvaluationException ex = assertThrows(EvaluationException.class, () -> {
            AstNode ast = new Parser(new Lexer("2^4096", Lexer.Mode.L_EXT).tokenize()).parse();
            Evaluator.evaluate(ast);
        });
        assertEquals(EvaluationErrorCode.RESULT_BITS_EXCEEDED, ex.getErrorCode());
    }

    @Test
    void evaluator_zeroPowerZero_mapped() throws Exception {
        EvaluationException ex = assertThrows(EvaluationException.class, () -> {
            AstNode ast = new Parser(new Lexer("0^0", Lexer.Mode.L_EXT).tokenize()).parse();
            Evaluator.evaluate(ast);
        });
        assertEquals(EvaluationErrorCode.ZERO_POWER_ZERO, ex.getErrorCode());
    }

    private static void assertLimitError(Runnable action, Rational.RationalError expected) {
        Rational.RationalLimitException ex = assertThrows(Rational.RationalLimitException.class, action::run);
        assertEquals(expected, ex.getError());
    }
}
