package ru.ildar.schoolpoint.assessment.application.validation.expression;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.math.BigInteger;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard.BoundCheck;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.EvaluationException;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Evaluator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Rational;
import ru.ildar.schoolpoint.assessment.application.verification.EquivalenceEngine;
import ru.ildar.schoolpoint.assessment.application.verification.StepNormalizer;

import java.util.List;
import java.util.stream.Stream;

/**
 * T5 — точечные исправления по замечаниям ревью (§5.2, §5.4.1, §5.7, §5.1/§5.6).
 */
class T5ReviewFixesTest {

    private static Rational evaluate(String input, ResourceGuard guard) throws Exception {
        AstNode ast = new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
        return Evaluator.evaluate(ast, guard);
    }

    private static long cost(String input) throws Exception {
        ResourceGuard guard = new ResourceGuard();
        evaluate(input, guard);
        return guard.getTotalConsumed();
    }

    // ==================== 1. Индекс RootNode ====================

    @Test
    void rootIndexNodeEntryChargedExactlyOnce() throws Exception {
        // Явный индекс [2] — тот же n=2, что и у \sqrt по умолчанию;
        // разница в стоимости ровно 1 unit за вход в реальный узел индекса.
        long implicit = cost("\\sqrt{16}");
        long explicit = cost("\\sqrt[2]{16}");
        assertEquals(implicit + 1, explicit);
        assertEquals(Rational.of(4), evaluate("\\sqrt[2]{16}", new ResourceGuard()));
    }

    @Test
    void rootOrderIndexRangeThenRadicandStillEnforced() {
        // Диагностический порядок: индекс проверяется до радиканда 1/0.
        EvaluationException ex = assertThrows(EvaluationException.class,
                () -> evaluate("\\sqrt[101]{1/0}", new ResourceGuard()));
        assertEquals(EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE, ex.getErrorCode());

        EvaluationException nonInteger = assertThrows(EvaluationException.class,
                () -> evaluate("\\sqrt[3.5]{8}", new ResourceGuard()));
        assertEquals(EvaluationErrorCode.ROOT_INDEX_NOT_INTEGER, nonInteger.getErrorCode());
    }

    // ==================== 2. S1 и реальные оболочки AST ====================

    @Test
    void s1ParenthesesWrapperChargedOnce() throws Exception {
        // (3) добавляет ровно один реальный узел ParenthesesNode к стоимости S1.
        long plain = cost("1/2/3/4");
        long wrapped = cost("1/2/(3)/4");
        assertEquals(plain + 1, wrapped);
        assertEquals(Rational.parse("2/3"), evaluate("1/2/(3)/4", new ResourceGuard()));
    }

    @Test
    void s1InnerChainNodeEntryChargedOnce() throws Exception {
        // n==3: реальный внутренний ChainNode и его ParenthesesNode-обёртка
        // тарифицируются ровно один раз каждый (+2 к синтетическому пути n==4).
        long plain = cost("1/2/3/4");
        long wrapped = cost("(1/2)/3/4");
        assertEquals(plain + 2, wrapped);
        // Дополнительная обёртка даёт ровно +1 unit
        assertEquals(wrapped + 1, cost("((1/2))/3/4"));
        assertEquals(Rational.parse("2/3"), evaluate("(1/2)/3/4", new ResourceGuard()));
    }

    // ==================== 3. C_GUARD Варианта B и нулевой множитель boundedPow ====================

    @Test
    void variantBUsesSingleGuardCharge() {
        ResourceGuard multiplication = new ResourceGuard();
        Rational.parse("2/3").multiply(Rational.parse("3/4"), multiplication);
        ResourceGuard division = new ResourceGuard();
        Rational.parse("2/3").divide(Rational.parse("3/4"), division);

        BigInteger n1 = BigInteger.valueOf(2), d1 = BigInteger.valueOf(3);
        BigInteger n2 = BigInteger.valueOf(3), d2 = BigInteger.valueOf(4);
        long expected = ResourceGuard.cGcd(n1, d2) + ResourceGuard.cGcd(n2, d1)
                + ResourceGuard.cDiv(n1, BigInteger.TWO)
                + ResourceGuard.cDiv(n2, BigInteger.valueOf(3))
                + ResourceGuard.cDiv(d1, BigInteger.valueOf(3))
                + ResourceGuard.cDiv(d2, BigInteger.TWO)
                + ResourceGuard.cGuard()
                + ResourceGuard.cMul(BigInteger.ONE, BigInteger.ONE)
                + ResourceGuard.cMul(BigInteger.ONE, BigInteger.TWO);
        // 2 C_GCD + 4 C_DIV + 1 C_GUARD + 2 C_MUL (§5.7)
        assertEquals(expected, multiplication.getTotalConsumed());
        // Прямой вызов Rational.divide не списывает C_CMP за проверку делителя —
        // это делает вызывающий Evaluator (ровно один раз на проверку).
        assertEquals(expected, division.getTotalConsumed());
    }

    @Test
    void boundedPowZeroMultiplierChargesOnlyCmp() throws Exception {
        Method boundedPow = Rational.class.getDeclaredMethod(
                "boundedPow", BigInteger.class, int.class, BigInteger.class, ResourceGuard.class);
        boundedPow.setAccessible(true);

        // Бюджета 11 достаточно, когда b = 0 (только C_CMP/C_SHIFT),
        // но недостаточно при b = 1 (есть C_DIV и C_MUL).
        ResourceGuard zero = new ResourceGuard(11);
        Object result = boundedPow.invoke(null, BigInteger.ZERO, 2, BigInteger.valueOf(100), zero);
        assertEquals(BigInteger.ZERO, result);

        ResourceGuard one = new ResourceGuard(11);
        InvocationTargetException ex = assertThrows(InvocationTargetException.class,
                () -> boundedPow.invoke(null, BigInteger.ONE, 2, BigInteger.valueOf(100), one));
        assertInstanceOf(ResourceGuard.ResourceExhaustedException.class, ex.getCause());
    }

    // ==================== 4. Ранний стоп pow по MAX_RESULT_BITS ====================

    @ParameterizedTest
    @MethodSource("powLimitCases")
    void powStopsEarlyOnGuaranteedResultBits(BigInteger base, long exponent) {
        Rational.RationalLimitException plain = assertThrows(Rational.RationalLimitException.class,
                () -> Rational.of(base).pow(exponent));
        assertEquals(Rational.RationalError.RESULT_BITS_EXCEEDED, plain.getError());

        Rational.RationalLimitException guarded = assertThrows(Rational.RationalLimitException.class,
                () -> Rational.of(base).pow(exponent, new ResourceGuard()));
        assertEquals(Rational.RationalError.RESULT_BITS_EXCEEDED, guarded.getError());
    }

    static Stream<Arguments> powLimitCases() {
        return Stream.of(
                Arguments.of(BigInteger.TWO, 4096L),
                Arguments.of(BigInteger.TWO, -4096L),
                Arguments.of(BigInteger.ONE.shiftLeft(2048), 3L)
        );
    }

    @Test
    void powWithinResultBitsStillSucceeds() {
        assertEquals(4096, Rational.of(2).pow(4095).getNumerator().bitLength());
        assertEquals(Rational.of(1), Rational.of(1).pow(4096));
    }

    // ==================== 5. Защитные проверки ResourceGuard ====================

    @Test
    void resourceGuardRejectsNegativeBudgetAndCost() {
        assertThrows(IllegalArgumentException.class, () -> new ResourceGuard(-1));
        assertEquals(0, new ResourceGuard(0).getRemainingBudget());

        ResourceGuard guard = new ResourceGuard(100);
        assertThrows(IllegalArgumentException.class, () -> guard.canAfford(-1));
        assertTrue(guard.canAfford(100));
        assertFalse(guard.canAfford(101));
    }

    @ParameterizedTest
    @MethodSource("invalidBounds")
    void classifyBoundRejectsInvalidArguments(int lo, int hi, int limit) {
        assertThrows(IllegalArgumentException.class, () -> ResourceGuard.classifyBound(lo, hi, limit));
    }

    static Stream<Arguments> invalidBounds() {
        return Stream.of(
                Arguments.of(-1, 5, 10),   // lo < 0
                Arguments.of(6, 5, 10),    // hi < lo
                Arguments.of(1, 5, -1)     // limit < 0
        );
    }

    @Test
    void classifyBoundStillClassifiesValidInputs() {
        assertEquals(BoundCheck.SAFE, ResourceGuard.classifyBound(0, 0, 0));
        assertEquals(BoundCheck.EXCEEDS, ResourceGuard.classifyBound(4097, 9000, 4096));
        assertEquals(BoundCheck.AMBIGUOUS, ResourceGuard.classifyBound(2048, 8194, 8193));
    }

    // ==================== R3-1: отложенное списание входа при откате S1 ====================

    private static ChainNode innerMultiplyChain() {
        // Реальный внутренний ChainNode, последний оператор которого НЕ DIVIDE:
        // шаблон S1 проходит условия 1–5, но отклоняется на последней проверке.
        return new ChainNode(
                List.of(new ChainOperator(BinaryOperator.MULTIPLY, "*")),
                List.of(new NumberNode(Rational.of(1), "1"), new NumberNode(Rational.of(2), "2")));
    }

    private static ChainNode outerDivideChain(AstNode first) {
        return new ChainNode(
                List.of(new ChainOperator(BinaryOperator.DIVIDE, "/"),
                        new ChainOperator(BinaryOperator.DIVIDE, "/")),
                List.of(first, new NumberNode(Rational.of(3), "3"),
                        new NumberNode(Rational.of(4), "4")));
    }

    @Test
    void s1BailoutDoesNotChargeWrappersTwice() throws Exception {
        ResourceGuard plainGuard = new ResourceGuard();
        Evaluator.evaluate(outerDivideChain(innerMultiplyChain()), plainGuard);

        ResourceGuard wrappedGuard = new ResourceGuard();
        Evaluator.evaluate(outerDivideChain(new ParenthesesNode(innerMultiplyChain())), wrappedGuard);

        // Обёртка оценивается только один раз — при откате на evaluateLeftAssociative.
        // До исправления вход в ParenthesesNode списывался заранее в tryS1Regroup и
        // повторно при обычной оценке (+2 вместо +1).
        assertEquals(plainGuard.getTotalConsumed() + 1, wrappedGuard.getTotalConsumed());
    }

    // ==================== R3-2: единый C_CMP за проверку делителя ====================

    @Test
    void evaluatorDivisionPaysZeroCheckOnlyOnce() throws Exception {
        ResourceGuard evaluatorGuard = new ResourceGuard();
        Rational fromEvaluator = evaluate("6/3", evaluatorGuard);

        ResourceGuard directGuard = new ResourceGuard();
        Rational direct = Rational.parse("6").divide(Rational.parse("3"), directGuard);

        assertEquals(direct, fromEvaluator);
        // Прямой вызов Rational.divide НЕ списывает C_CMP; Evaluator списывает его
        // один раз перед проверкой нуля. Разница = 3 входа в узлы AST + 1 C_CMP.
        assertEquals(18, directGuard.getTotalConsumed());
        assertEquals(directGuard.getTotalConsumed() + 3 + ResourceGuard.cCmp(),
                evaluatorGuard.getTotalConsumed());
    }

    // ==================== R3-3: битность отрицательных чисел ====================

    @Test
    void negativeBigIntegerUsesAbsoluteBitLength() {
        BigInteger limitValue = BigInteger.ONE.shiftLeft(4096);  // 4097 бит
        BigInteger withinLimit = BigInteger.ONE.shiftLeft(4095); // 4096 бит

        // BigInteger.bitLength() для -2^4096 returns 4096; abs().bitLength() = 4097
        assertEquals(4096, limitValue.negate().bitLength());
        assertEquals(4097, limitValue.negate().abs().bitLength());

        assertFalse(ResourceGuard.checkBitLength(limitValue.negate(), ResourceGuard.MAX_RESULT_BITS));
        assertFalse(ResourceGuard.checkBitLength(limitValue, ResourceGuard.MAX_RESULT_BITS));
        assertTrue(ResourceGuard.checkBitLength(withinLimit.negate(), ResourceGuard.MAX_RESULT_BITS));

        assertThrows(ArithmeticException.class,
                () -> ResourceGuard.checkResultBits(limitValue.negate(), BigInteger.ONE));
        assertDoesNotThrow(
                () -> ResourceGuard.checkResultBits(withinLimit.negate(), BigInteger.ONE));
    }



    // ==================== R4: промежуточная битность baseN/baseD в pow ====================

    @Test
    void powSquaredBaseStopsBeforeResultGrows() {
        BigInteger base = BigInteger.ONE.shiftLeft(4095);  // 4096 бит, resultN ещё = 1
        ResourceGuard guard = new ResourceGuard();

        Rational.RationalLimitException ex = assertThrows(Rational.RationalLimitException.class,
                () -> Rational.of(base).pow(4096, guard));
        assertEquals(Rational.RationalError.RESULT_BITS_EXCEEDED, ex.getError());
        // Отказ произошёл на первом возведении основания в квадрат: бюджет почти не тронут
        assertTrue(guard.getTotalConsumed() < 10_000);
        assertTrue(guard.getRemainingBudget() > ResourceGuard.MAX_AST_BUDGET - 10_000);
    }

    @Test
    void powSquaredBaseThroughEvaluatorMapsToComputationLimit() throws Exception {
        String expression = "(2^4095)^4096";  // ≤ 1000 символов
        ResourceGuard guard = new ResourceGuard();
        AstNode ast = new Parser(new Lexer(expression, Lexer.Mode.L_EXT).tokenize()).parse();
        EvaluationException ex = assertThrows(EvaluationException.class,
                () -> Evaluator.evaluate(ast, guard));
        assertEquals(EvaluationErrorCode.RESULT_BITS_EXCEEDED, ex.getErrorCode());
        assertTrue(guard.getRemainingBudget() > 0);  // не BUDGET_EXHAUSTED

        ExpressionValidator validator = new ExpressionValidatorImpl(
                new InputContractValidator(),
                new StepNormalizer(),
                new EquivalenceEngine()
        );
        ExpressionValidationResult student = validator.validate(
                new ExpressionValidationRequest("1", expression));
        assertEquals(ExpressionValidationStatus.NON_EVALUABLE, student.status());
        assertEquals(ExpressionStudentErrorCode.COMPUTATION_LIMIT_EXCEEDED,
                student.studentErrorCode());

        ExpressionValidationResult reference = validator.validate(
                new ExpressionValidationRequest(expression, "1"));
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, reference.status());
        assertEquals(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT,
                reference.contractErrorCode());

        // Граница 4096 бит по-прежнему проходит
        assertEquals(4096, Rational.of(2).pow(4095).getNumerator().bitLength());
    }

}
