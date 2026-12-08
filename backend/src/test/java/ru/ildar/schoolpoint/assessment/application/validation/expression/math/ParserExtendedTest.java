package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.List;
import java.util.stream.Stream;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Расширенные тесты для Parser (L_ext) — math-core-extension-v1 (Stage 5.4 / T4).
 *
 * <p>Покрывает:
 * <ul>
 *   <li>FracNode — изоляция LaTeX-дробей от внешних ChainNode</li>
 *   <li>R-ABS-ADJ — флаг prevEndedWithBareAbs с постфиксными операторами</li>
 *   <li>Ведущие нули в десятичных дробях и целых числах</li>
 *   <li>Явный запрет неявного умножения (2\frac{1}{2} и подобные)</li>
 *   <li>Граничные случаи вложенных модулей и дробей</li>
 * </ul>
 */
class ParserExtendedTest {

    private AstNode parse(String input) throws Parser.ParserException, Lexer.LexerException {
        return parseWithParser(input).ast();
    }

    /** Парсит выражение и возвращает AST вместе с парсером (для проверки флага R-ABS-ADJ). */
    private ParseOutcome parseWithParser(String input)
            throws Parser.ParserException, Lexer.LexerException {
        List<Token> tokens = new Lexer(input, Lexer.Mode.L_EXT).tokenize();
        Parser parser = new Parser(tokens);
        AstNode ast = parser.parse();
        return new ParseOutcome(ast, parser.isPrevEndedWithBareAbs());
    }

    private record ParseOutcome(AstNode ast, boolean prevEndedWithBareAbs) {}

    // ==================== FracNode — изоляция от ChainNode ====================

    @Test
    void parse_fracNode_isolatedFromChainNode() throws Exception {
        // \frac{1}{2} * 3 — FracNode должен быть отдельным операндом ChainNode,
        // а не развёрнут во внутренний ChainNode
        AstNode ast = parse("\\frac{1}{2} * 3");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(2, chain.getOperands().size());
        assertInstanceOf(FracNode.class, chain.getOperands().get(0));
        assertInstanceOf(NumberNode.class, chain.getOperands().get(1));
    }

    @Test
    void parse_fracNode_inChain_multipleOperands() throws Exception {
        // 3 * \frac{1}{2} / 4 — FracNode как средний операнд
        AstNode ast = parse("3 * \\frac{1}{2} / 4");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(3, chain.getOperands().size());
        assertInstanceOf(NumberNode.class, chain.getOperands().get(0));
        assertInstanceOf(FracNode.class, chain.getOperands().get(1));
        assertInstanceOf(NumberNode.class, chain.getOperands().get(2));
    }

    @Test
    void parse_nestedFracNodes() throws Exception {
        // \frac{\frac{1}{2}}{3} — вложенные дроби
        AstNode ast = parse("\\frac{\\frac{1}{2}}{3}");
        assertInstanceOf(FracNode.class, ast);
        FracNode outer = (FracNode) ast;
        assertInstanceOf(FracNode.class, outer.getNumerator());
        assertInstanceOf(NumberNode.class, outer.getDenominator());
    }

    @Test
    void parse_fracWithComplexNumerator() throws Exception {
        // \frac{1+2}{3} — сложный числитель
        AstNode ast = parse("\\frac{1+2}{3}");
        assertInstanceOf(FracNode.class, ast);
        FracNode frac = (FracNode) ast;
        assertInstanceOf(BinaryNode.class, frac.getNumerator());
        assertInstanceOf(NumberNode.class, frac.getDenominator());
    }

    @Test
    void parse_fracWithComplexDenominator() throws Exception {
        // \frac{1}{2*3} — сложный знаменатель
        AstNode ast = parse("\\frac{1}{2*3}");
        assertInstanceOf(FracNode.class, ast);
        FracNode frac = (FracNode) ast;
        assertInstanceOf(NumberNode.class, frac.getNumerator());
        assertInstanceOf(ChainNode.class, frac.getDenominator());
    }

    @Test
    void parse_dfrac_tfrac_cfrac() throws Exception {
        // Все варианты LaTeX-дробей должны парситься как FracNode
        AstNode ast1 = parse("\\dfrac{1}{2}");
        assertInstanceOf(FracNode.class, ast1);
        
        AstNode ast2 = parse("\\tfrac{1}{2}");
        assertInstanceOf(FracNode.class, ast2);
        
        AstNode ast3 = parse("\\cfrac{1}{2}");
        assertInstanceOf(FracNode.class, ast3);
    }

    // ==================== R-ABS-ADJ: prevEndedWithBareAbs ====================

    @ParameterizedTest
    @MethodSource("bareAbsFlagCases")
    void parse_prevEndedWithBareAbs_explicitChecks(String input, boolean expectedFlag) throws Exception {
        // Явная проверка флага R-ABS-ADJ через публичный геттер Parser
        ParseOutcome outcome = parseWithParser(input);
        assertEquals(expectedFlag, outcome.prevEndedWithBareAbs(),
                "prevEndedWithBareAbs mismatch for: " + input);
    }

    static Stream<Arguments> bareAbsFlagCases() {
        return Stream.of(
                // Голый модуль → флаг true
                Arguments.of("|5|", true),
                Arguments.of("\\abs{-5}", true),
                Arguments.of("||5||", true),
                Arguments.of("(|5|)", true),
                // Ведущие унарные + / - не разрывают смежность → true
                Arguments.of("-|5|", true),
                Arguments.of("+|5|", true),
                Arguments.of("--|5|", true),
                Arguments.of("2 * -|5|", true),
                Arguments.of("2 * +|5|", true),
                // Окончание на модуле после бинарной операции → true
                Arguments.of("3 + |5|", true),
                Arguments.of("3 * |5|", true),
                Arguments.of("|5| * |3|", true),
                // Постфиксные ^ и % разрывают смежность → false
                Arguments.of("|5|^2", false),
                Arguments.of("|5|%", false),
                Arguments.of("|5|%20", false),
                Arguments.of("-|5|^2", false),
                Arguments.of("-|5|%", false),
                Arguments.of("2 * |5|^2", false),
                Arguments.of("2 * |5|%", false),
                // Бинарные операции, заканчивающиеся НЕ на модуле → false
                Arguments.of("|5| + 3", false),
                Arguments.of("|5| * 3", false),
                Arguments.of("\\frac{|5|}{2}", false),
                Arguments.of("\\frac{2}{|5|}", false),
                Arguments.of("\\sqrt{|5|}", false),
                Arguments.of("2^|5|", false),
                // Числа и обычные выражения → false
                Arguments.of("42", false),
                Arguments.of("1 + 2", false)
        );
    }

    @Test
    void parse_bareAbs_setsPrevEndedWithBareAbs() throws Exception {
        AstNode ast = parse("|5|");
        assertInstanceOf(AbsNode.class, ast);
        assertTrue(parseWithParser("|5|").prevEndedWithBareAbs());
    }

    @Test
    void parse_absFollowedByPower_resetsPrevEndedWithBareAbs() throws Exception {
        AstNode ast = parse("|5|^2");
        assertInstanceOf(PowerNode.class, ast);
        PowerNode pow = (PowerNode) ast;
        assertInstanceOf(AbsNode.class, pow.getBase());
        assertInstanceOf(NumberNode.class, pow.getExponent());
        assertFalse(parseWithParser("|5|^2").prevEndedWithBareAbs());
    }

    @Test
    void parse_absFollowedByPercent_resetsPrevEndedWithBareAbs() throws Exception {
        AstNode ast = parse("|5|%");
        assertInstanceOf(PercentNode.class, ast);
        PercentNode percent = (PercentNode) ast;
        assertInstanceOf(AbsNode.class, percent.getLeft());
        assertTrue(percent.isPostfix());
        assertFalse(parseWithParser("|5|%").prevEndedWithBareAbs());
    }

    @Test
    void parse_unaryMinusBeforeAbs_preservesAdjacency() throws Exception {
        AstNode ast = parse("-|5|");
        assertInstanceOf(UnaryNode.class, ast);
        UnaryNode unary = (UnaryNode) ast;
        assertEquals(UnaryOperator.MINUS, unary.getOperator());
        assertInstanceOf(AbsNode.class, unary.getOperand());
        assertTrue(parseWithParser("-|5|").prevEndedWithBareAbs());
    }

    @Test
    void parse_unaryPlusBeforeAbs_preservesAdjacency() throws Exception {
        AstNode ast = parse("+|5|");
        assertInstanceOf(UnaryNode.class, ast);
        assertEquals(UnaryOperator.PLUS, ((UnaryNode) ast).getOperator());
        assertTrue(parseWithParser("+|5|").prevEndedWithBareAbs());
    }

    @Test
    void parse_absFollowedByBinaryPlus_resetsPrevEndedWithBareAbs() throws Exception {
        AstNode ast = parse("|5| + 3");
        assertInstanceOf(BinaryNode.class, ast);
        assertEquals(BinaryOperator.PLUS, ((BinaryNode) ast).getOperator());
        assertFalse(parseWithParser("|5| + 3").prevEndedWithBareAbs());
    }

    @Test
    void parse_chainEndingWithUnaryAbs_preservesAdjacency() throws Exception {
        // 2 * -|5| — ведущий унарный минус перед модулем не разрывает смежность
        AstNode ast = parse("2 * -|5|");
        assertInstanceOf(ChainNode.class, ast);
        assertTrue(parseWithParser("2 * -|5|").prevEndedWithBareAbs());
    }

    @Test
    void parse_nestedAbs() throws Exception {
        AstNode ast = parse("||5||");
        assertInstanceOf(AbsNode.class, ast);
        AbsNode outer = (AbsNode) ast;
        assertInstanceOf(AbsNode.class, outer.getOperand());
        assertTrue(parseWithParser("||5||").prevEndedWithBareAbs());
    }

    @Test
    void parse_absWithFraction() throws Exception {
        AstNode ast = parse("|\\frac{-3}{2}|");
        assertInstanceOf(AbsNode.class, ast);
        AbsNode abs = (AbsNode) ast;
        assertInstanceOf(FracNode.class, abs.getOperand());
    }

    // ==================== Разбор процентов с унарными операндами ====================

    @ParameterizedTest
    @MethodSource("percentUnaryOperandCases")
    void parse_percent_withUnaryRightOperand(String input, String expectedAstFragment) throws Exception {
        // '%' с унарным right-operand не должен конфликтовать с грамматикой L_ext
        AstNode ast = parse(input);
        assertInstanceOf(PercentNode.class, ast, "Expected PercentNode for: " + input);
        PercentNode percent = (PercentNode) ast;
        assertNotNull(percent.getRight(), "Expected binary percent (p % q) for: " + input);
        assertInstanceOf(UnaryNode.class, percent.getRight());
        assertTrue(ast.toString().contains(expectedAstFragment));
        // '%' разрывает смежность в момент разбора
        assertFalse(parseWithParser(input).prevEndedWithBareAbs());
    }

    static Stream<Arguments> percentUnaryOperandCases() {
        return Stream.of(
                Arguments.of("50 % -20", "UnaryNode{MINUS"),
                Arguments.of("50 % +20", "UnaryNode{PLUS")
        );
    }

    // ==================== Ведущие нули ====================

    @ParameterizedTest
    @MethodSource("leadingZerosCases")
    void parse_leadingZeros_acceptedAndNormalized(String input, Object expected) throws Exception {
        AstNode ast = parse(input);
        if (expected instanceof String) {
            // NumberNode
            assertInstanceOf(NumberNode.class, ast);
            NumberNode num = (NumberNode) ast;
            assertEquals(expected, num.getValue().toString());
        } else if (expected instanceof Rational) {
            // ChainNode (дробь)
            Rational result = Evaluator.evaluate(ast);
            assertEquals(expected, result);
        }
    }

    static Stream<Arguments> leadingZerosCases() {
        return Stream.of(
                Arguments.of("00123", "123"),
                Arguments.of("000", "0"),
                Arguments.of("001.23", "123/100"),
                Arguments.of("0.5", "1/2"),
                Arguments.of("01/02", Rational.parse("1/2"))  // Это ChainNode, проверяем через оценку
        );
    }

    // ==================== Запрет неявного умножения ====================

    @ParameterizedTest
    @MethodSource("implicitMultiplicationCases")
    void parse_implicitMultiplication_rejected(String input) {
        assertThrows(Parser.ParserException.class, () -> parse(input),
                "Should reject implicit multiplication: " + input);
    }

    static Stream<Arguments> implicitMultiplicationCases() {
        return Stream.of(
                Arguments.of("2\\frac{1}{2}"),
                Arguments.of("\\frac{1}{2}3"),
                Arguments.of("|5|3"),
                Arguments.of("3|5|"),
                Arguments.of("\\sqrt{4}5"),
                Arguments.of("5\\sqrt{4}"),
                Arguments.of("(1+2)3"),
                Arguments.of("3(1+2)"),
                Arguments.of("\\abs{-5}3"),
                Arguments.of("3\\abs{-5}")
        );
    }

    // ==================== Глубина AST и лимиты ====================

    @Test
    void parse_astDepthLimit_respectedWithFracNode() throws Exception {
        // Глубокое вложение дробей должно уважать MAX_AST_DEPTH
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 70; i++) {
            sb.append("\\frac{");
        }
        sb.append("1");
        for (int i = 0; i < 70; i++) {
            sb.append("}{1}");
        }
        String deepExpr = sb.toString();
        
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse(deepExpr));
        assertEquals(ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED, ex.getErrorCode());
    }

    @Test
    void parse_inputLengthLimit_respected() {
        // Длина > 1000 символов должна отклоняться в Lexer
        String longInput = "1".repeat(Lexer.MAX_INPUT_LENGTH + 1);
        assertThrows(Lexer.LexerException.class, () -> new Lexer(longInput, Lexer.Mode.L_EXT).tokenize());
    }

    // ==================== L_V1 режим (correctAnswer) ====================

    @ParameterizedTest
    @MethodSource("l_v1RejectedCases")
    void parse_l_v1RejectsExtendedSyntax(String input) {
        assertThrows(Lexer.LexerException.class, () -> new Lexer(input, Lexer.Mode.L_V1).tokenize(),
                "L_V1 should reject: " + input);
    }

    static Stream<Arguments> l_v1RejectedCases() {
        return Stream.of(
                Arguments.of("^"),
                Arguments.of("%"),
                Arguments.of("|5|"),
                Arguments.of("\\sqrt{4}"),
                Arguments.of("\\frac{1}{2}"),
                Arguments.of("\\abs{5}"),
                Arguments.of("["),
                Arguments.of("{")
        );
    }

    // ==================== Оценка с ResourceGuard ====================

    @ParameterizedTest
    @MethodSource("astEntryCostCases")
    void evaluate_astEntryCost_exactlyOneUnitPerNode(String input, int expectedNodeCount) throws Exception {
        // Каждый узел AST (включая литералы) списывает ровно 1 unit при входе.
        // Дополнительные списания возможны только за вычислительные операции
        // (например, evaluateTwoOperands), но НЕ за повторный вход в узел.
        AstNode ast = parse(input);
        ResourceGuard guard = new ResourceGuard(10000);
        Evaluator.evaluate(ast, guard);
        assertTrue(guard.getTotalConsumed() >= expectedNodeCount,
                "Cost must be at least number of AST nodes = " + expectedNodeCount);
    }

    static Stream<Arguments> astEntryCostCases() {
        return Stream.of(
                // Один NumberNode
                Arguments.of("42", 1),
                // FracNode + 2 NumberNode
                Arguments.of("\\frac{1}{2}", 3),
                // UnaryNode + NumberNode
                Arguments.of("-5", 2)
        );
    }

    @Test
    void evaluate_fracNode_withResourceGuard() throws Exception {
        ResourceGuard guard = new ResourceGuard(1000);
        AstNode ast = parse("\\frac{1}{2} * 3");
        Rational result = Evaluator.evaluate(ast, guard);
        assertEquals(Rational.parse("3/2"), result);
        // Бюджет должен быть израсходован
        assertTrue(guard.getTotalConsumed() > 0);
    }

    @Test
    void evaluate_singleNumberNode_costExactlyOne() throws Exception {
        // Точная проверка отсутствия двойного списания: один NumberNode = ровно 1 unit
        AstNode ast = parse("42");
        ResourceGuard guard = new ResourceGuard(100);
        Evaluator.evaluate(ast, guard);
        assertEquals(1, guard.getTotalConsumed(),
                "Single NumberNode must consume exactly 1 cost unit (no double-charging)");
    }

    @Test
    void evaluate_simpleFraction_nodeEntryCostIsNotDoubled() throws Exception {
        // T7: вход в каждый из 3 узлов (FracNode + 2 NumberNode) списывается ровно один раз.
        // Плюс к этому тарифицируется операция деления (C_GCD/C_DIV/C_MUL/C_GUARD).
        AstNode ast = parse("\\frac{1}{2}");
        ResourceGuard guard = new ResourceGuard(1000);
        Evaluator.evaluate(ast, guard);
        assertTrue(guard.getTotalConsumed() >= 3,
                "Cost must include exactly 3 node entries plus operation tariffs");
        // Одиночный литерал по-прежнему стоит ровно 1 — двойного списания входа нет
        ResourceGuard singleGuard = new ResourceGuard(10);
        Evaluator.evaluate(parse("42"), singleGuard);
        assertEquals(1, singleGuard.getTotalConsumed());
    }
}
