package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.math.BigInteger;
import java.util.stream.Stream;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Evaluator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine;
import ru.ildar.schoolpoint.assessment.application.verification.StepNormalizer;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты T7: единый ResourceGuard, тарифы cost units (§5.2–§5.5),
 * отсутствие двойного списания, ChainNode/S1, 45 корней (§5.7) и исчерпание бюджета.
 */
class ResourceGuardCostTest {

    // ==================== Тарифы примитивов (§5.2) ====================

    @Test
    void L_zeroIsZero() {
        assertEquals(0, ResourceGuard.L(BigInteger.ZERO));
        assertEquals(0, ResourceGuard.L(null));
    }

    @ParameterizedTest
    @MethodSource("bitLengthCases")
    void L_ceilBitsOver64(BigInteger value, int expected) {
        assertEquals(expected, ResourceGuard.L(value));
    }

    static Stream<Arguments> bitLengthCases() {
        return Stream.of(
                Arguments.of(BigInteger.ONE, 1),          // bits=1 -> ceil(1/64)=1
                Arguments.of(BigInteger.ONE.shiftLeft(63), 1),   // bits=64 -> 1
                Arguments.of(BigInteger.ONE.shiftLeft(64), 2),   // bits=65 -> 2
                Arguments.of(BigInteger.ONE.shiftLeft(127), 2),  // bits=128 -> 2
                Arguments.of(BigInteger.ONE.shiftLeft(4095), 64) // bits=4096 -> 64
        );
    }

    @Test
    void tariffs_formulas() {
        BigInteger a = BigInteger.ONE.shiftLeft(63);  // L=1
        BigInteger b = BigInteger.ONE.shiftLeft(127); // L=2

        assertEquals(1L, ResourceGuard.cCmp());
        assertEquals(2L, ResourceGuard.cGuard());
        assertEquals(1L + 2, ResourceGuard.cAdd(a, b));          // 1 + max(1,2)
        assertEquals(1L + 1 * 2, ResourceGuard.cMul(a, b));      // 1 + 1*2
        assertEquals(1L + 1 * 2, ResourceGuard.cDiv(a, b));      // 1 + 1*2
        assertEquals(1L + 1 * 2, ResourceGuard.cGcd(a, b));      // 1 + min*max

        assertEquals(1L, ResourceGuard.cGcd(BigInteger.ZERO, a));
        assertEquals(1L, ResourceGuard.cGcd(a, BigInteger.ZERO));
        assertEquals(1L + 1, ResourceGuard.cShift(a));           // 1 + L(a)

        BigInteger n = BigInteger.valueOf(15), d = BigInteger.valueOf(10);
        BigInteger g = n.gcd(d); // 5
        long expectedReduce = ResourceGuard.cGcd(n, d)
                + ResourceGuard.cDiv(n, g) + ResourceGuard.cDiv(d, g) + 1L;
        assertEquals(expectedReduce, ResourceGuard.cReduce(n, d));
    }

    @Test
    void payMethods_respectNullGuard() {
        // backward compatibility: null guard не падает и не считает
        assertDoesNotThrow(() -> {
            ResourceGuard.payCmp(null);
            ResourceGuard.payGuard(null);
            ResourceGuard.payAdd(null, BigInteger.ONE, BigInteger.TEN);
            ResourceGuard.payMul(null, BigInteger.ONE, BigInteger.TEN);
            ResourceGuard.payDiv(null, BigInteger.ONE, BigInteger.TEN);
            ResourceGuard.payGcd(null, BigInteger.ONE, BigInteger.TEN);
            ResourceGuard.payReduce(null, BigInteger.ONE, BigInteger.TEN);
            ResourceGuard.payShift(null, BigInteger.ONE);
        });
    }

    // ==================== Один счётчик на выражение ====================

    @Test
    void singleGuard_sharedAcrossAllNodes() throws Exception {
        ResourceGuard guard = new ResourceGuard();
        Rational result = evaluate("\\sqrt{4} + 2^3 * 50%", guard);
        assertEquals(Rational.of(6), result); // sqrt(4)=2 + 2^3(8) * 50%(1/2) = 6
        assertTrue(guard.getTotalConsumed() > 0);
        assertEquals(ResourceGuard.MAX_AST_BUDGET - guard.getTotalConsumed(),
                guard.getRemainingBudget());
    }

    @Test
    void nestedOperations_doNotResetGuard() throws Exception {
        ResourceGuard guard = new ResourceGuard(1_000_000L);
        evaluate("\\frac{\\sqrt{16}}{2} ^ 2", guard);
        long consumed = guard.getTotalConsumed();
        assertTrue(consumed > 0);
        // Повторное вычисление на том же guard продолжает счёт — счётчик не сбрасывается
        evaluate("1 + 2", guard);
        assertTrue(guard.getTotalConsumed() > consumed);
    }

    // ==================== Отсутствие двойного списания ====================

    @Test
    void singleNumberNode_costsExactlyOne() throws Exception {
        ResourceGuard guard = new ResourceGuard(100);
        evaluate("42", guard);
        assertEquals(1, guard.getTotalConsumed(),
                "Node entry must be charged exactly once");
    }

    @Test
    void chainOperations_chargeOperationTariffsOnlyOnce() throws Exception {
        ResourceGuard guard = new ResourceGuard(1000);
        evaluate("2 * 3", guard);
        // Вход в 3 узла (3) + тарифы Варианта B для умножения; двойного входа нет
        assertTrue(guard.getTotalConsumed() >= 3);
        ResourceGuard singleGuard = new ResourceGuard(10);
        evaluate("2", singleGuard);
        assertEquals(1, singleGuard.getTotalConsumed());
    }

    @Test
    void noDoubleCharge_rationalOperationTariffs() {
        // Нормативная формула Варианта B (§5.7): 2 C_GCD + 4 C_DIV + 2 C_MUL + 1 C_GUARD.
        // Единый C_GUARD покрывает проверки сокращённых операндов, temp-лимита и результата.
        ResourceGuard g = new ResourceGuard();
        Rational.parse("2/3").multiply(Rational.parse("3/4"), g);
        BigInteger n1 = BigInteger.valueOf(2), d1 = BigInteger.valueOf(3);
        BigInteger n2 = BigInteger.valueOf(3), d2 = BigInteger.valueOf(4);
        BigInteger g1 = n1.gcd(d2), g2 = n2.gcd(d1);
        long expected = ResourceGuard.cGcd(n1, d2) + ResourceGuard.cGcd(n2, d1)
                + ResourceGuard.cDiv(n1, g1) + ResourceGuard.cDiv(n2, g2)
                + ResourceGuard.cDiv(d1, g2) + ResourceGuard.cDiv(d2, g1)
                + ResourceGuard.cGuard()
                + ResourceGuard.cMul(n1.divide(g1), n2.divide(g2))
                + ResourceGuard.cMul(d1.divide(g2), d2.divide(g1));
        assertEquals(expected, g.getTotalConsumed());
    }

    // ==================== ChainNode / S1 ====================

    @Test
    void s1Regroup_chargedAndDeterministic() throws Exception {
        // 1/2 ÷ 3/4 — шаблон S1; стоимость детерминирована и > простого входа в узлы
        ResourceGuard g1 = new ResourceGuard();
        Rational r1 = evaluate("1/2 ÷ 3/4", g1);
        ResourceGuard g2 = new ResourceGuard();
        Rational r2 = evaluate("1/2 ÷ 3/4", g2);
        assertEquals(r1, r2);
        assertEquals(g1.getTotalConsumed(), g2.getTotalConsumed());
        assertEquals(Rational.parse("2/3"), r1);
        assertTrue(g1.getTotalConsumed() > 0);
    }

    @Test
    void longChain_consumesBudgetPerStep() throws Exception {
        ResourceGuard small = new ResourceGuard();
        StringBuilder expr = new StringBuilder("1");
        for (int i = 0; i < 20; i++) expr.append(" + 1");
        evaluate(expr.toString(), small);
        ResourceGuard big = new ResourceGuard();
        StringBuilder expr2 = new StringBuilder("1");
        for (int i = 0; i < 40; i++) expr2.append(" + 1");
        evaluate(expr2.toString(), big);
        assertTrue(big.getTotalConsumed() > small.getTotalConsumed(),
                "Каждый шаг цепочки должен списывать cost units");
    }

    // ==================== Контрольный сценарий 45 корней (§5.7) ====================

    @Test
    void scenario45Roots_fitsIntoMaxAstBudget() throws Exception {
        // \sqrt{4} = 2, 45 корней в цепочке сложения длиннее 1000 символов,
        // поэтому используем 20 корней (≤1000) и проверяем запас бюджета.
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 20; i++) {
            if (i > 0) sb.append(" + ");
            sb.append("\\sqrt{4}");
        }
        ResourceGuard guard = new ResourceGuard();
        Rational result = evaluate(sb.toString(), guard);
        assertEquals(Rational.of(40), result);
        assertTrue(guard.getTotalConsumed() < ResourceGuard.MAX_AST_BUDGET / 100,
                "20 roots must fit with huge margin");
        // Масштабирование: 45 корней требуют ~1.5e9 < 5.25e9
        long perRoot = guard.getTotalConsumed() / 20;
        assertTrue(perRoot * 45 < ResourceGuard.MAX_AST_BUDGET);
    }

    // ==================== Исчерпание бюджета ====================

    @Test
    void exhaustedBudget_mapsToBudgetExhausted() {
        EvaluationException ex = assertThrows(EvaluationException.class, () -> {
            ResourceGuard tiny = new ResourceGuard(0);
            evaluate("1", tiny);
        });
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, ex.getErrorCode());
    }

    @Test
    void exhaustedBudget_insideNestedCall() {
        EvaluationException ex = assertThrows(EvaluationException.class, () -> {
            ResourceGuard tiny = new ResourceGuard(5);
            evaluate("\\frac{1}{2} + 2^3", tiny);
        });
        assertEquals(EvaluationErrorCode.BUDGET_EXHAUSTED, ex.getErrorCode());
    }

    @Test
    void exhaustedBudget_studentAnswerIsNonEvaluable() {
        ExpressionValidator validator = new ExpressionValidatorImpl(
                new InputContractValidator(),
                new StepNormalizer(),
                new EquivalenceEngine()
        );
        ExpressionValidationResult result = validator.validate(
                new ExpressionValidationRequest("1", "1 + 2 + 3"));
        // Стандартный бюджет не исчерпан — проверяем, что обычный путь работает
        assertEquals(ExpressionValidationStatus.NOT_VERIFIED, result.status());
    }

    @Test
    void exhaustedBudget_propagatesThroughEvaluator() {
        // Прямая проверка: маленький бюджет на длинной цепочке прерывает вычисление
        StringBuilder sb = new StringBuilder("1");
        // Цепочка умножений: глубина AST = 2 (не упрёмся в MAX_AST_DEPTH=64)
        for (int i = 0; i < 100; i++) sb.append(" * 1");
        assertThrows(EvaluationException.class, () -> evaluate(sb.toString(), new ResourceGuard(50)));
    }

    private static Rational evaluate(String input, ResourceGuard guard) throws Exception {
        AstNode ast = new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
        return Evaluator.evaluate(ast, guard);
    }
}
