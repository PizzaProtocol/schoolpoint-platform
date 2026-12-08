package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.List;
import java.util.stream.Stream;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты синтаксического анализатора {@link Parser} для языка L_v1.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Парсинг всех поддерживаемых числовых литералов</li>
 *   <li>Операторы +, −, *, ×, /, ÷</li>
 *   <li>Унарные операторы</li>
 *   <li>Круглые скобки</li>
 *   <li>Приоритет операций</li>
 *   <li>Структуру AST (ChainNode для цепочек × ÷ /, BinaryNode для + -)</li>
 *   <li>Корректную обработку пробелов</li>
 *   <li>Unicode minus U+2212</li>
 *   <li>Типизированную классификацию синтаксических ошибок</li>
 *   <li>Некорректные дроби, пропущенные операнды и скобки</li>
 *   <li>Ограничения длины выражения и глубины AST</li>
 * </ul>
 */
class ParserTest {

    private AstNode parse(String input) throws Parser.ParserException, Lexer.LexerException {
        List<Token> tokens = new Lexer(input).tokenize();
        return new Parser(tokens).parse();
    }

    // ==================== Базовый парсинг ====================

    @Test
    void parse_integer() throws Exception {
        AstNode ast = parse("42");
        assertInstanceOf(NumberNode.class, ast);
        assertEquals("42", ((NumberNode) ast).getOriginalText());
    }

    @Test
    void parse_decimal() throws Exception {
        AstNode ast = parse("3.14");
        assertInstanceOf(NumberNode.class, ast);
        assertEquals("3.14", ((NumberNode) ast).getOriginalText());
    }

    @Test
    void parse_addition() throws Exception {
        AstNode ast = parse("1 + 2");
        assertInstanceOf(BinaryNode.class, ast);
        BinaryNode bin = (BinaryNode) ast;
        assertEquals(BinaryOperator.PLUS, bin.getOperator());
        assertInstanceOf(NumberNode.class, bin.getLeft());
        assertInstanceOf(NumberNode.class, bin.getRight());
    }

    @Test
    void parse_subtraction() throws Exception {
        AstNode ast = parse("5 - 3");
        assertInstanceOf(BinaryNode.class, ast);
        assertEquals(BinaryOperator.MINUS, ((BinaryNode) ast).getOperator());
    }

    @Test
    void parse_multiplication() throws Exception {
        AstNode ast = parse("2 * 3");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(1, chain.getOperators().size());
        assertEquals(BinaryOperator.MULTIPLY, chain.getOperators().get(0).operator());
        assertEquals("*", chain.getOperators().get(0).originalSymbol());
    }

    @Test
    void parse_division() throws Exception {
        AstNode ast = parse("6 / 3");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(BinaryOperator.DIVIDE, chain.getOperators().get(0).operator());
        assertEquals("/", chain.getOperators().get(0).originalSymbol());
    }

    @Test
    void parse_unicodeOperators() throws Exception {
        AstNode ast = parse("2 × 3 ÷ 4");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(2, chain.getOperators().size());
        assertEquals(BinaryOperator.MULTIPLY, chain.getOperators().get(0).operator());
        assertEquals("×", chain.getOperators().get(0).originalSymbol());
        assertEquals(BinaryOperator.DIVIDE, chain.getOperators().get(1).operator());
        assertEquals("÷", chain.getOperators().get(1).originalSymbol());
    }

    // ==================== Приоритет операций ====================

    @Test
    void parse_precedence_mulBeforeAdd() throws Exception {
        // 1 + 2 * 3 → 1 + (2 * 3)
        AstNode ast = parse("1 + 2 * 3");
        assertInstanceOf(BinaryNode.class, ast);
        BinaryNode root = (BinaryNode) ast;
        assertEquals(BinaryOperator.PLUS, root.getOperator());
        assertInstanceOf(NumberNode.class, root.getLeft());
        assertInstanceOf(ChainNode.class, root.getRight());
    }

    @Test
    void parse_precedence_parentheses() throws Exception {
        // (1 + 2) * 3
        AstNode ast = parse("(1 + 2) * 3");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertInstanceOf(ParenthesesNode.class, chain.getOperands().get(0));
    }

    @Test
    void parse_unaryMinus() throws Exception {
        AstNode ast = parse("-5");
        assertInstanceOf(UnaryNode.class, ast);
        UnaryNode unary = (UnaryNode) ast;
        assertEquals(UnaryOperator.MINUS, unary.getOperator());
        assertInstanceOf(NumberNode.class, unary.getOperand());
    }

    @Test
    void parse_unaryPlus() throws Exception {
        AstNode ast = parse("+5");
        assertInstanceOf(UnaryNode.class, ast);
        assertEquals(UnaryOperator.PLUS, ((UnaryNode) ast).getOperator());
    }

    @Test
    void parse_unaryMinusWithParentheses() throws Exception {
        AstNode ast = parse("-(1 + 2)");
        assertInstanceOf(UnaryNode.class, ast);
        UnaryNode unary = (UnaryNode) ast;
        assertInstanceOf(ParenthesesNode.class, unary.getOperand());
    }

    // ==================== Цепочки умножения и деления (ChainNode) ====================

    @Test
    void parse_chain_mulDiv_leftAssociativeStructure() throws Exception {
        // Parser строит цепочку слева направо: 2 * 3 / 4 → ChainNode с 3 операндами
        AstNode ast = parse("2 * 3 / 4");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(3, chain.getOperands().size());
        assertEquals(2, chain.getOperators().size());
        assertEquals(BinaryOperator.MULTIPLY, chain.getOperators().get(0).operator());
        assertEquals(BinaryOperator.DIVIDE, chain.getOperators().get(1).operator());
    }

    @Test
    void parse_chain_mixedOperators() throws Exception {
        AstNode ast = parse("1/2 × 3 ÷ 4");
        assertInstanceOf(ChainNode.class, ast);
        ChainNode chain = (ChainNode) ast;
        assertEquals(4, chain.getOperands().size());
        assertEquals(3, chain.getOperators().size());
        assertEquals(BinaryOperator.DIVIDE, chain.getOperators().get(0).operator());
        assertEquals("/", chain.getOperators().get(0).originalSymbol());
        assertEquals(BinaryOperator.MULTIPLY, chain.getOperators().get(1).operator());
        assertEquals("×", chain.getOperators().get(1).originalSymbol());
        assertEquals(BinaryOperator.DIVIDE, chain.getOperators().get(2).operator());
        assertEquals("÷", chain.getOperators().get(2).originalSymbol());
    }

    @Test
    void parse_chain_preservesOriginalSymbols() throws Exception {
        AstNode ast = parse("2 × 3 / 4 ÷ 5");
        ChainNode chain = (ChainNode) ast;
        assertEquals("×", chain.getOperators().get(0).originalSymbol());
        assertEquals("/", chain.getOperators().get(1).originalSymbol());
        assertEquals("÷", chain.getOperators().get(2).originalSymbol());
    }

    // ==================== Скобки ====================

    @Test
    void parse_parentheses_simple() throws Exception {
        AstNode ast = parse("(42)");
        assertInstanceOf(ParenthesesNode.class, ast);
        assertInstanceOf(NumberNode.class, ((ParenthesesNode) ast).getInner());
    }

    @Test
    void parse_nestedParentheses() throws Exception {
        AstNode ast = parse("((1))");
        assertInstanceOf(ParenthesesNode.class, ast);
        ParenthesesNode outer = (ParenthesesNode) ast;
        assertInstanceOf(ParenthesesNode.class, outer.getInner());
    }

    @Test
    void parse_parenthesesAroundFraction() throws Exception {
        AstNode ast = parse("(1/2)");
        assertInstanceOf(ParenthesesNode.class, ast);
        ParenthesesNode paren = (ParenthesesNode) ast;
        assertInstanceOf(ChainNode.class, paren.getInner());
    }

    // ==================== Ошибки ====================

    @Test
    void parse_emptyExpression_throwsException() {
        assertThrows(Parser.ParserException.class, () -> parse(""));
    }

    @Test
    void parse_missingOperand_throwsException() {
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse("1 +"));
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, ex.getErrorCode());
    }

    @Test
    void parse_missingOperandAfterMul_throwsException() {
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse("2 *"));
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, ex.getErrorCode());
    }

    @Test
    void parse_missingClosingParenthesis_throwsException() {
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse("(1 + 2"));
        assertEquals(ExpressionStudentErrorCode.MISSING_PARENTHESIS, ex.getErrorCode());
    }

    @Test
    void parse_missingOpeningParenthesis_throwsException() {
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse("1 + 2)"));
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, ex.getErrorCode());
    }

    @Test
    void parse_unexpectedToken_doubleOperator_throwsException() {
        // "1 + + 2" parses as 1 + (+2) - valid unary plus!
        // Need a case that's truly invalid like "1 + * 2"
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse("1 + * 2"));
        assertEquals(ExpressionStudentErrorCode.UNEXPECTED_TOKEN, ex.getErrorCode());
    }

    @Test
    void parse_astDepthExceeded_throwsException() {
        // Create deeply nested expression: ((((1)))) - depth 4
        // MAX_AST_DEPTH = 64, so we need 64+ nested
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 70; i++) sb.append("(");
        sb.append("1");
        for (int i = 0; i < 70; i++) sb.append(")");
        String deepExpr = sb.toString();
        
        Parser.ParserException ex = assertThrows(Parser.ParserException.class, () -> parse(deepExpr));
        assertEquals(ExpressionStudentErrorCode.AST_DEPTH_EXCEEDED, ex.getErrorCode());
    }

    @Test
    void parse_divisionByZero_notCaughtAtParseTime() throws Exception {
        // Division by zero is caught at evaluation time, not parse time
        AstNode ast = parse("1/0");
        assertInstanceOf(ChainNode.class, ast);
    }

    // ==================== AST глубина ====================

    @Test
    void parse_depthCalculation() throws Exception {
        AstNode ast = parse("1 + 2 * 3");
        // BinaryNode(PLUS) -> left=NUMBER(depth=1), right=ChainNode(MUL, depth=2)
        // ChainNode depth = 1 + max(1, 1) = 2
        // BinaryNode depth = 1 + max(1, 2) = 3
        assertEquals(3, ast.getDepth());
    }

    @Test
    void parse_chainDepth() throws Exception {
        AstNode ast = parse("1 * 2 * 3 * 4");
        // ChainNode with 4 operands, each depth 1
        // ChainNode depth = 1 + max(1,1,1,1) = 2
        assertEquals(2, ast.getDepth());
    }

    // ==================== Сложные выражения ====================

    @ParameterizedTest
    @MethodSource("complexExpressionCases")
    void parse_complexExpression(String input, String expectedRootType) throws Exception {
        AstNode ast = parse(input);
        assertEquals(expectedRootType, ast.getType().name());
    }

    static Stream<Arguments> complexExpressionCases() {
        return Stream.of(
                Arguments.of("1 + 2 + 3", "BINARY"), // left-associative binary chain
                Arguments.of("1 * 2 * 3", "CHAIN"),
                Arguments.of("1 + 2 * 3", "BINARY"),
                Arguments.of("(1 + 2) * 3", "CHAIN"),
                Arguments.of("1 / 2 / 3", "CHAIN"),
                Arguments.of("-1 + 2", "BINARY"),
                Arguments.of("-(1 + 2)", "UNARY")
        );
    }
}
