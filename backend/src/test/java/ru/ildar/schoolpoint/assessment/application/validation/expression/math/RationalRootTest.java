package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.math.BigInteger;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты T6: точные целочисленные корни {@code exactIntRoot} / {@code nthRoot}
 * и порядок вычисления в {@code Evaluator.evaluateRoot}
 * (math-core-extension-v1 §§2, 5.1, 5.3–5.6, 7).
 */
class RationalRootTest {

    /**
     * Локальный тестовый helper: создаёт Rational через Rational.of(BigInteger, BigInteger),
     * не используя Rational.parse.
     */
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

    // ==================== exactIntRoot: точные корни ====================

    @ParameterizedTest
    @MethodSource("exactRootCases")
    void exactIntRoot_exactRoots(BigInteger M, int n, BigInteger expected) {
        assertEquals(Optional.of(expected), Rational.exactIntRoot(M, n));
    }

    static Stream<Arguments> exactRootCases() {
        return Stream.of(
                Arguments.of(BigInteger.valueOf(9), 2, BigInteger.valueOf(3)),
                Arguments.of(BigInteger.valueOf(27), 3, BigInteger.valueOf(3)),
                Arguments.of(BigInteger.ONE, 100, BigInteger.ONE),
                Arguments.of(BigInteger.ZERO, 2, BigInteger.ZERO),
                Arguments.of(BigInteger.valueOf(1_000_000), 2, BigInteger.valueOf(1000))
        );
    }

    @Test
    void exactIntRoot_perfectSquare4096Bits() {
        // §5.7: (2^2048-1)^2 имеет 4096 бит, корень 2^2048-1 укладывается в результат
        BigInteger root = BigInteger.ONE.shiftLeft(2048).subtract(BigInteger.ONE);
        assertEquals(Optional.of(root), Rational.exactIntRoot(root.multiply(root), 2));
    }

    @Test
    void exactIntRoot_perfectCubeLarge() {
        BigInteger root = BigInteger.ONE.shiftLeft(500).add(BigInteger.ONE);
        assertEquals(Optional.of(root), Rational.exactIntRoot(root.pow(3), 3));
    }

    // ==================== exactIntRoot: отсутствие корня и ранний стоп ====================

    @ParameterizedTest
    @MethodSource("noExactRootCases")
    void exactIntRoot_noRoot_returnsEmptyWithoutResourceError(BigInteger M, int n) {
        // Ранний выход за M — штатное сравнение, НЕ COMPUTATION_LIMIT_EXCEEDED (§2.1 п.4)
        Optional<BigInteger> result = Rational.exactIntRoot(M, n);
        assertTrue(result.isEmpty(), "Expected no exact root for " + M + "^1/" + n);
    }

    static Stream<Arguments> noExactRootCases() {
        return Stream.of(
                Arguments.of(BigInteger.valueOf(10), 2),
                Arguments.of(BigInteger.valueOf(2), 2),
                Arguments.of(BigInteger.valueOf(26), 3),
                Arguments.of(BigInteger.valueOf(2), 100)
        );
    }

    @Test
    void exactIntRoot_earlyStop_noExceptionOnManyIterations() {
        // Большое неточное число: ранний стоп срабатывает на каждой итерации,
        // но исключения resource-limit быть не должно
        BigInteger M = BigInteger.ONE.shiftLeft(2047).add(BigInteger.ONE);
        assertDoesNotThrow(() -> Rational.exactIntRoot(M, 2));
        assertTrue(Rational.exactIntRoot(M, 2).isEmpty());
    }

    @Test
    void exactIntRoot_negativeM_returnsEmpty() {
        assertTrue(Rational.exactIntRoot(BigInteger.valueOf(-4), 2).isEmpty());
        assertTrue(Rational.exactIntRoot(BigInteger.valueOf(-27), 3).isEmpty());
    }

    @Test
    void exactIntRoot_invalidIndex_throws() {
        assertThrows(IllegalArgumentException.class,
                () -> Rational.exactIntRoot(BigInteger.valueOf(4), 1));
        assertThrows(IllegalArgumentException.class,
                () -> Rational.exactIntRoot(BigInteger.valueOf(4), 0));
    }

    // ==================== nthRoot через Evaluator (Parser → AST → Evaluator) ====================

    @ParameterizedTest
    @MethodSource("nthRootExactCases")
    void nthRoot_exactValuesViaEvaluator(String expression, Rational expected) throws Exception {
        assertEquals(expected, evaluate(expression));
    }

    static Stream<Arguments> nthRootExactCases() {
        return Stream.of(
                Arguments.of("\\sqrt{16}", q("4")),
                Arguments.of("\\sqrt[3]{27}", q("3")),
                Arguments.of("\\sqrt[100]{1}", q("1")),
                Arguments.of("\\sqrt{4/9}", q("2/3")),
                Arguments.of("\\sqrt[3]{8/27}", q("2/3")),
                Arguments.of("\\sqrt[4]{16/81}", q("2/3")),
                Arguments.of("\\sqrt{0/7}", q("0"))
        );
    }

    @Test
    void nthRoot_q1_doesNotComputeDenominatorRoot() throws Exception {
        BigInteger root = BigInteger.ONE.shiftLeft(100);
        assertEquals(q(root.toString()),
                evaluate("\\sqrt{" + BigInteger.ONE.shiftLeft(200) + "}"));
    }

    @ParameterizedTest
    @MethodSource("nthRootNoRootCases")
    void nthRoot_noExactRootViaEvaluator(String expression, EvaluationErrorCode expected) {
        EvaluationException ex = evaluateError(expression);
        assertEquals(expected, ex.getErrorCode());
    }

    static Stream<Arguments> nthRootNoRootCases() {
        return Stream.of(
                Arguments.of("\\sqrt{10}", EvaluationErrorCode.EXACT_ROOT_NOT_EXISTS),
                Arguments.of("\\sqrt{2/3}", EvaluationErrorCode.EXACT_ROOT_NOT_EXISTS),
                Arguments.of("\\sqrt{4/3}", EvaluationErrorCode.EXACT_ROOT_NOT_EXISTS)
        );
    }

    @Test
    void nthRoot_indexOutOfBoundsViaEvaluator() {
        assertEquals(EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE,
                evaluateError("\\sqrt[1]{4}").getErrorCode());
        assertEquals(EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE,
                evaluateError("\\sqrt[101]{4}").getErrorCode());
    }

    @Test
    void nthRoot_negativeEvenViaEvaluator() {
        assertEquals(EvaluationErrorCode.EVEN_ROOT_OF_NEGATIVE,
                evaluateError("\\sqrt{-4}").getErrorCode());
        assertEquals(EvaluationErrorCode.EVEN_ROOT_OF_NEGATIVE,
                evaluateError("\\sqrt[4]{-4/9}").getErrorCode());
    }

    @Test
    void nthRoot_negativeOddPreservesSignViaEvaluator() throws Exception {
        assertEquals(q("-2"), evaluate("\\sqrt[3]{-8}"));
        assertEquals(q("-2/3"), evaluate("\\sqrt[3]{-8/27}"));
    }

    @Test
    void nthRoot_resultWithinMaxResultBitsViaEvaluator() throws Exception {
        BigInteger root = BigInteger.ONE.shiftLeft(2048).subtract(BigInteger.ONE);
        assertEquals(Rational.of(root), evaluate("\\sqrt{(2^{2048}-1)^2}"));
    }
    // ==================== Evaluator: порядок и статусы ====================

    @ParameterizedTest
    @MethodSource("rootOrderCases")
    void evaluator_indexCheckedBeforeRadicand(String expression, EvaluationErrorCode expected) {
        // Индекс проверяется ДО вычисления радиканда: 1/0 не должен привести к DIVISION_BY_ZERO
        EvaluationException ex = assertThrows(EvaluationException.class, () -> evaluate(expression));
        assertEquals(expected, ex.getErrorCode());
    }

    static Stream<Arguments> rootOrderCases() {
        return Stream.of(
                Arguments.of("\\sqrt[101]{1/0}", EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE),
                Arguments.of("\\sqrt[1]{1/0}", EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE),
                Arguments.of("\\sqrt[3.5]{8}", EvaluationErrorCode.ROOT_INDEX_NOT_INTEGER)
        );
    }

    @Test
    void evaluator_evenRootOfNegative_noSearch_errorCode() throws Exception {
        EvaluationException ex = assertThrows(EvaluationException.class, () -> evaluate("\\sqrt{-4}"));
        assertEquals(EvaluationErrorCode.EVEN_ROOT_OF_NEGATIVE, ex.getErrorCode());
        EvaluationException ex4 = assertThrows(EvaluationException.class, () -> evaluate("\\sqrt[4]{-16}"));
        assertEquals(EvaluationErrorCode.EVEN_ROOT_OF_NEGATIVE, ex4.getErrorCode());
    }

    @Test
    void evaluator_oddRootOfNegative_preservesSign() throws Exception {
        assertEquals(Rational.of(-2), evaluate("\\sqrt[3]{-8}"));
        assertEquals(q("-2/3"), evaluate("\\sqrt[3]{-8/27}"));
    }

    @Test
    void evaluator_noExactRoot_nonEvaluableCode() {
        EvaluationException ex = assertThrows(EvaluationException.class, () -> evaluate("\\sqrt{2}"));
        assertEquals(EvaluationErrorCode.EXACT_ROOT_NOT_EXISTS, ex.getErrorCode());
    }

    @Test
    void evaluator_4096BitRoot_success() throws Exception {
        assertEquals(q(BigInteger.ONE.shiftLeft(2048).subtract(BigInteger.ONE).toString()),
                evaluate("\\sqrt{(2^2048-1)^2}"));
    }

    // ==================== Legacy-тесты nthRoot как метода Rational (не в контракте) ====================

    @ParameterizedTest
    @MethodSource("nthRootCasesLegacy")
    @Disabled("nthRoot как метод Rational не в контракте")
    void nthRoot_exactValues_Legacy(Rational radicand, int n, Rational expected) {
    }

    static Stream<Arguments> nthRootCasesLegacy() {
        return Stream.of(
                Arguments.of(Rational.of(16), 2, Rational.of(4)),
                Arguments.of(Rational.of(27), 3, Rational.of(3)),
                Arguments.of(Rational.of(1), 100, Rational.of(1)),
                Arguments.of(q("4/9"), 2, q("2/3")),
                Arguments.of(q("8/27"), 3, q("2/3")),
                Arguments.of(q("16/81"), 4, q("2/3")),
                Arguments.of(q("0/7"), 2, Rational.of(0))
        );
    }

    @ParameterizedTest
    @MethodSource("nthRootNoRootCasesLegacy")
    @Disabled("nthRoot как метод Rational не в контракте")
    void nthRoot_noExactRationalRoot_Legacy(Rational radicand, int n) {
    }

    static Stream<Arguments> nthRootNoRootCasesLegacy() {
        return Stream.of(
                Arguments.of(Rational.of(10), 2),
                Arguments.of(q("2/3"), 2),
                Arguments.of(q("4/3"), 2)
        );
    }

    @Test
    @Disabled("nthRoot как метод Rational не в контракте")
    void nthRoot_indexOutOfBounds_Legacy() {
    }

    @Test
    @Disabled("nthRoot как метод Rational не в контракте")
    void nthRoot_negativeEven_Legacy() {
    }

    @Test
    @Disabled("nthRoot как метод Rational не в контракте")
    void nthRoot_negativeOdd_preservesSign_Legacy() {
    }

    @Test
    @Disabled("nthRoot как метод Rational не в контракте")
    void nthRoot_resultWithinMaxResultBits_Legacy() {
    }

    private static Rational evaluate(String input) throws Exception {
        AstNode ast = new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
        return Evaluator.evaluate(ast);
    }

    private static EvaluationException evaluateError(String input) {
        return assertThrows(EvaluationException.class, () -> evaluate(input));
    }
}
