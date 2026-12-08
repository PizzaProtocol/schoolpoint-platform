package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.List;
import java.util.stream.Stream;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты вычислителя {@link Evaluator} для языка L_v1.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Вычисление всех поддерживаемых AST-узлов</li>
 *   <li>Точное вычисление цепочек умножения и деления</li>
 *   <li>Семантику S1 (regroup Core) — обязательные регрессионные тесты</li>
 *   <li>Левоассоциативное вычисление цепочек, не соответствующих шаблону S1</li>
 *   <li>Обработку деления на ноль</li>
 *   <li>Неподдерживаемые операции</li>
 *   <li>Классификацию ошибок вычисления</li>
 * </ul>
 *
 * <p>Обязательные контрольные примеры S1 (таблица из спецификации):
 * <pre>
 * 1/2 ÷ 3/4        → 2/3
 * 1/2/3/4          → 2/3
 * 1/(2×3)/4        → 1/24
 * 2×3×4/5          → 24/5
 * 2/3 × 3/4        → 6/12
 * 1/2 × 3/4        → 3/8
 * 1/2 × 3 ÷ 4      → 3/8
 * 1/2 ÷ 3 × 4      → 4/6
 * 2 × 3 ÷ 4        → 6/4
 * (1/2) × 3 ÷ 4    → 3/8
 * ((1/2)/3) × 4 ÷ 5 → 2/15
 * </pre>
 */
class EvaluatorTest {

    private Rational evaluate(String input) throws Exception {
        List<Token> tokens = new Lexer(input).tokenize();
        AstNode ast = new Parser(tokens).parse();
        return Evaluator.evaluate(ast);
    }

    // ==================== Базовые операции ====================

    @Test
    void evaluate_number() throws Exception {
        assertEquals(Rational.of(42), evaluate("42"));
        assertEquals(Rational.parse("-7"), evaluate("-7"));
        assertEquals(Rational.parse("3.5"), evaluate("3.5"));
    }

    @Test
    void evaluate_addition() throws Exception {
        assertEquals(Rational.of(3), evaluate("1 + 2"));
        assertEquals(Rational.parse("5/6"), evaluate("1/2 + 1/3"));
    }

    @Test
    void evaluate_subtraction() throws Exception {
        assertEquals(Rational.of(2), evaluate("5 - 3"));
        assertEquals(Rational.parse("1/6"), evaluate("1/2 - 1/3"));
    }

    @Test
    void evaluate_unaryMinus() throws Exception {
        assertEquals(Rational.of(-5), evaluate("-5"));
        assertEquals(Rational.parse("-3/2"), evaluate("-(1 + 1/2)"));
    }

    @Test
    void evaluate_unaryPlus() throws Exception {
        assertEquals(Rational.of(5), evaluate("+5"));
    }

    @Test
    void evaluate_parentheses() throws Exception {
        assertEquals(Rational.of(3), evaluate("(1 + 2)"));
        assertEquals(Rational.of(9), evaluate("(1 + 2) * 3"));
    }

    // ==================== Умножение и деление (ChainNode) ====================

    @Test
    void evaluate_simpleMultiplication() throws Exception {
        assertEquals(Rational.of(6), evaluate("2 * 3"));
        assertEquals(Rational.parse("3/8"), evaluate("1/2 * 3/4"));
    }

    @Test
    void evaluate_simpleDivision() throws Exception {
        assertEquals(Rational.of(2), evaluate("6 / 3"));
        assertEquals(Rational.parse("2/3"), evaluate("1/2 / 3/4"));
    }

    @Test
    void evaluate_unicodeOperators() throws Exception {
        assertEquals(Rational.of(6), evaluate("2 × 3"));
        assertEquals(Rational.parse("2/3"), evaluate("1/2 ÷ 3/4"));
    }

    // ==================== S1 Regroup контрольные примеры (ОБЯЗАТЕЛЬНЫЕ) ====================

    @ParameterizedTest
    @MethodSource("s1TestCases")
    void evaluate_s1RegroupCases(String expression, String expected) throws Exception {
        Rational result = evaluate(expression);
        Rational expectedRational = Rational.parse(expected);
        assertEquals(expectedRational, result, 
                "S1 test failed for: " + expression + " → expected " + expected + ", got " + result);
    }

    static Stream<Arguments> s1TestCases() {
        return Stream.of(
                // Классические примеры S1 regroup
                Arguments.of("1/2 ÷ 3/4", "2/3"),
                Arguments.of("1/2/3/4", "2/3"),
                Arguments.of("1/(2×3)/4", "1/24"),
                Arguments.of("2×3×4/5", "24/5"),
                
                // Примеры из спецификации с конкретными результатами (несокращённые!)
                Arguments.of("2/3 × 3/4", "6/12"),    // НЕ 1/2!
                Arguments.of("1/2 × 3/4", "3/8"),
                Arguments.of("1/2 × 3 ÷ 4", "3/8"),
                Arguments.of("1/2 ÷ 3 × 4", "4/6"),   // НЕ 2/3!
                Arguments.of("2 × 3 ÷ 4", "6/4"),     // НЕ 3/2!
                Arguments.of("(1/2) × 3 ÷ 4", "3/8"),
                Arguments.of("((1/2)/3) × 4 ÷ 5", "2/15")
        );
    }

    // ==================== Левоассоциативность для не-S1 цепочек ====================

    @Test
    void evaluate_leftAssociative_chainNotMatchingS1() throws Exception {
        // 1/2/3 - не триггерит S1 (нет умножения перед последним делением)
        // Левоассоциативно: (1/2)/3 = 1/6
        assertEquals(Rational.parse("1/6"), evaluate("1/2/3"));
    }

    @Test
    void evaluate_leftAssociative_multipleDivisions_threeOperands() throws Exception {
        // 8/2/2 - три операнда, S1 не применяется (нужно >=4 операнда для S1)
        // Левоассоциативно: (8/2)/2 = 4/2 = 2
        assertEquals(Rational.of(2), evaluate("8/2/2"));
    }

    @Test
    void evaluate_s1AppliesToFourOperandChain() throws Exception {
        // 8/2/2/2 - четыре операнда, S1 применяется!
        // S1 для divide: (a·d)/(b·c) = (8·2)/(2·2) = 16/4 = 4
        assertEquals(Rational.of(4), evaluate("8/2/2/2"));
    }

    @Test
    void evaluate_leftAssociative_mixedWithAddition() throws Exception {
        // 1 + 2/3/4 = 1 + ((2/3)/4) = 1 + 2/12 = 1 + 1/6 = 7/6
        assertEquals(Rational.parse("7/6"), evaluate("1 + 2/3/4"));
    }

    // ==================== Деление на ноль ====================

    @Test
    void evaluate_divisionByZero_throwsException() {
        assertThrows(EvaluationException.class, () -> evaluate("1/0"));
        assertThrows(EvaluationException.class, () -> evaluate("1 ÷ 0"));
    }

    @Test
    void evaluate_divisionByZeroInChain_throwsException() {
        assertThrows(EvaluationException.class, () -> evaluate("1/2/0"));
    }

    @Test
    void evaluate_divisionByZero_S1_rightDivisorZero_noMulCost() throws Exception {
        // 1/2 × 3 ÷ 0 — S1 шаблон: ((1/2) × 3) ÷ 0, d=0.
        // Проверяем, что проверка d.isZero() сработала ДО вычисления a,b и умножений.
        // Стоимость: только вход в корневой ChainNode (1 unit).
        ResourceGuard guard = new ResourceGuard();
        List<Token> tokens = new Lexer("1/2 × 3 ÷ 0").tokenize();
        AstNode ast = new Parser(tokens).parse();
        EvaluationException ex = assertThrows(EvaluationException.class, 
                () -> Evaluator.evaluate(ast, guard));
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, ex.getErrorCode());
        // Базовая стоимость входа в узлы AST для "1/2 × 3 ÷ 0" (4 операнда = 4 NumberNode + 1 ChainNode = 5)
        // Но S1 срабатывает ДО рекурсивного входа в a,b, поэтому списывается только 1 (корневой ChainNode).
        assertEquals(1, guard.getTotalConsumed(), 
                "Expected only root node entry cost (1), no multiplication costs charged before zero check");
    }

    // ==================== S1: division by zero and zero numerator tests ====================

    @Test
    void evaluate_divisionByZero_S1_1_2_0_throwsException() throws Exception {
        // 1/2/0 — S1 не применяется (3 операнда < 4), левоассоциативно: (1/2)/0
        assertThrows(EvaluationException.class, () -> evaluate("1/2/0"));
    }

    @Test
    void evaluate_divisionByZero_S1_1_2_mul_3_div_0_throwsException() throws Exception {
        // 1/2 × 3 ÷ 0 — S1 шаблон: ((1/2) × 3) ÷ 0, d=0.
        assertThrows(EvaluationException.class, () -> evaluate("1/2 × 3 ÷ 0"));
    }

    @Test
    void evaluate_zeroNumerator_S1_returnsZero() throws Exception {
        // 0/2/3 — нулевой числитель, делителей на ноль нет.
        // Для 3 операндов S1 не применяется (нужно >=4 операнда), левоассоциативно: (0/2)/3 = 0.
        assertEquals(Rational.of(0), evaluate("0/2/3"));
    }

    // ==================== Ошибки вычисления ====================

    @Test
    void evaluate_nullNode_throwsException() {
        EvaluationException ex = assertThrows(EvaluationException.class, () -> Evaluator.evaluate(null));
        assertEquals(EvaluationErrorCode.EVALUATION_ERROR, ex.getErrorCode());
    }

    // ==================== Сравнение с valueEquals ====================

    @Test
    void evaluate_mathematicalEquivalence_notStringComparison() throws Exception {
        // 2/3 × 3/4 = 6/12, mathematically equals 1/2 but structurally different
        Rational result = evaluate("2/3 × 3/4");
        assertEquals(Rational.parse("6/12"), result); // structural match
        assertTrue(result.valueEquals(Rational.parse("1/2"))); // mathematical equivalence
    }

    // ==================== ResourceGuard cost tests for S1 error cases and bailout ====================

    @Test
    void evaluate_S1_divisionByZero_d_costOnlyRootEntry() throws Exception {
        // 1/2 × 3 ÷ 0 — S1 срабатывает, d=0.
        // Проверяем, что списывается только вход в корневой ChainNode (1 unit).
        // Умножения a,b и проверка c не должны списываться.
        ResourceGuard guard = new ResourceGuard();
        List<Token> tokens = new Lexer("1/2 × 3 ÷ 0").tokenize();
        AstNode ast = new Parser(tokens).parse();
        EvaluationException ex = assertThrows(EvaluationException.class,
                () -> Evaluator.evaluate(ast, guard));
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, ex.getErrorCode());
        // Стоимость: только вход в корневой ChainNode (1 unit).
        long cost = guard.getTotalConsumed();
        assertEquals(1, cost, "Expected only root node entry cost (1), no multiplication costs before zero check");
    }

    @Test
    void evaluate_S1_divisionByZero_cZeroDivide_checksBeforeAB() throws Exception {
        ResourceGuard guard = new ResourceGuard();
        AstNode ast = new Parser(new Lexer("1/2 ÷ 0 ÷ 3").tokenize()).parse();
        EvaluationException ex = assertThrows(EvaluationException.class,
                () -> Evaluator.evaluate(ast, guard));
        assertEquals(EvaluationErrorCode.DIVISION_BY_ZERO, ex.getErrorCode());
        assertEquals(1, guard.getTotalConsumed());
    }

    @Test
    void evaluate_S1_bailout_noRegroupCost() throws Exception {
        // 1/2/3 — 3 операнда, S1 не применяется. Регрупп не выполняется.
        ResourceGuard guard = new ResourceGuard();
        AstNode ast = new Parser(new Lexer("1/2/3").tokenize()).parse();
        assertEquals(Rational.parse("1/6"), Evaluator.evaluate(ast, guard));
        assertEquals(12, guard.getTotalConsumed());
    }

    @Test
    void evaluate_S1_success_costIncludesRegroup() throws Exception {
        // 1/2/3/4 — 4 операнда, S1 применяется. Стоимость включает regroup.
        ResourceGuard guard = new ResourceGuard();
        AstNode ast = new Parser(new Lexer("1/2/3/4").tokenize()).parse();
        assertEquals(Rational.parse("2/3"), Evaluator.evaluate(ast, guard));
        assertEquals(15, guard.getTotalConsumed());
    }
}
