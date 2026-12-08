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
 * Тесты лексического анализатора {@link Lexer} для языка L_v1.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Распознавание чисел (целых и десятичных)</li>
 *   <li>Распознавание операторов (+, -, *, /, ×, ÷, −)</li>
 *   <li>Распознавание скобок</li>
 *   <li>Обработку пробелов</li>
 *   <li>Unicode minus (U+2212)</li>
 *   <li>Типизированную классификацию ошибок</li>
 *   <li>Ограничение длины входной строки</li>
 * </ul>
 */
class LexerTest {

    @Test
    void tokenize_integer() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("42").tokenize();
        assertEquals(2, tokens.size()); // NUMBER + EOF
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals("42", tokens.get(0).getText());
        assertEquals(Token.Type.EOF, tokens.get(1).getType());
    }

    @Test
    void tokenize_negativeInteger() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("-7").tokenize();
        assertEquals(3, tokens.size()); // MINUS + NUMBER + EOF
        assertEquals(Token.Type.MINUS, tokens.get(0).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(1).getType());
        assertEquals("7", tokens.get(1).getText());
    }

    @Test
    void tokenize_decimal() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("3.14").tokenize();
        assertEquals(2, tokens.size());
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals("3.14", tokens.get(0).getText());
    }

    @Test
    void tokenize_allOperators() throws Lexer.LexerException {
        String input = "+ - * / × ÷";
        List<Token> tokens = new Lexer(input).tokenize();
        
        assertEquals(Token.Type.PLUS, tokens.get(0).getType());
        assertEquals(Token.Type.MINUS, tokens.get(1).getType());
        assertEquals(Token.Type.MULTIPLY, tokens.get(2).getType());
        assertEquals("*", tokens.get(2).getOriginalSymbol());
        assertEquals(Token.Type.DIVIDE, tokens.get(3).getType());
        assertEquals("/", tokens.get(3).getOriginalSymbol());
        assertEquals(Token.Type.MULTIPLY, tokens.get(4).getType());
        assertEquals("×", tokens.get(4).getOriginalSymbol());
        assertEquals(Token.Type.DIVIDE, tokens.get(5).getType());
        assertEquals("÷", tokens.get(5).getOriginalSymbol());
    }

    @Test
    void tokenize_unicodeMinus() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("−5").tokenize(); // U+2212
        assertEquals(3, tokens.size());
        assertEquals(Token.Type.MINUS, tokens.get(0).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(1).getType());
    }

    @Test
    void tokenize_parentheses() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("(1+2)").tokenize();
        assertEquals(Token.Type.LPAREN, tokens.get(0).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(1).getType());
        assertEquals(Token.Type.PLUS, tokens.get(2).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(3).getType());
        assertEquals(Token.Type.RPAREN, tokens.get(4).getType());
    }

    @Test
    void tokenize_ignoresWhitespace() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("  1  +  2  ").tokenize();
        // NUMBER(1), PLUS, NUMBER(2), EOF = 4 tokens
        assertEquals(4, tokens.size());
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals(Token.Type.PLUS, tokens.get(1).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
    }

    @Test
    void tokenize_numberHasCorrectPosition() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("  42").tokenize();
        // offset = 2 (two leading spaces)
        assertEquals(2, tokens.get(0).getStartPos());
        assertEquals(4, tokens.get(0).getEndPos());
    }

    @Test
    void tokenize_numberValueIsRational() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("1.5").tokenize();
        Rational value = tokens.get(0).getNumberValue();
        assertEquals(3, value.getNumerator().intValue());
        assertEquals(2, value.getDenominator().intValue());
    }

    @Test
    void tokenize_emptyString_returnsOnlyEOF() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("").tokenize();
        assertEquals(1, tokens.size());
        assertEquals(Token.Type.EOF, tokens.get(0).getType());
    }

    @Test
    void tokenize_onlyWhitespace_returnsOnlyEOF() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("   ").tokenize();
        assertEquals(1, tokens.size());
        assertEquals(Token.Type.EOF, tokens.get(0).getType());
    }

    @ParameterizedTest
    @MethodSource("invalidCharacterCases")
    void tokenize_invalidCharacter_throwsLexerException(String input, int expectedPos, ExpressionStudentErrorCode expectedCode) {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer(input).tokenize());
        assertEquals(expectedPos, ex.getPosition());
        assertEquals(expectedCode, ex.getErrorCode());
    }

    static Stream<Arguments> invalidCharacterCases() {
        return Stream.of(
                Arguments.of("x", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION), // variable
                Arguments.of("@", 0, ExpressionStudentErrorCode.UNEXPECTED_TOKEN),
                Arguments.of("#", 0, ExpressionStudentErrorCode.UNEXPECTED_TOKEN)
        );
    }

    @ParameterizedTest
    @MethodSource("l_v1_InvalidCharacterCases")
    void tokenize_invalidCharacter_L_v1_throwsLexerException(String input, int expectedPos, ExpressionStudentErrorCode expectedCode) {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer(input, Lexer.Mode.L_V1).tokenize());
        assertEquals(expectedPos, ex.getPosition());
        assertEquals(expectedCode, ex.getErrorCode());
    }

    static Stream<Arguments> l_v1_InvalidCharacterCases() {
        return Stream.of(
                Arguments.of("^", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION), // power
                Arguments.of("2^3", 1, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION),
                Arguments.of("%", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION), // percent
                Arguments.of("|", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION), // pipes
                Arguments.of("\\sqrt{4}", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION), // LaTeX
                Arguments.of("[", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION), // brackets
                Arguments.of("{", 0, ExpressionStudentErrorCode.UNSUPPORTED_OPERATION)  // braces
        );
    }

    @Test
    void tokenize_invalidNumberFormat_throwsLexerException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("1..2").tokenize());
        assertEquals(ExpressionStudentErrorCode.INVALID_FRACTION, ex.getErrorCode());
    }

    @Test
    void tokenize_lengthExceedsLimit_throwsException() {
        String longInput = "1".repeat(Lexer.MAX_INPUT_LENGTH + 1);
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer(longInput).tokenize());
        assertEquals(ExpressionStudentErrorCode.EXPRESSION_TOO_LONG, ex.getErrorCode());
    }

    @Test
    void tokenize_lengthAtLimit_succeeds() throws Lexer.LexerException {
        String input = "1".repeat(Lexer.MAX_INPUT_LENGTH);
        List<Token> tokens = new Lexer(input).tokenize();
        assertEquals(2, tokens.size()); // NUMBER + EOF
    }

    @Test
    void tokenize_complexExpression() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("1/2 × 3 ÷ 4").tokenize();
        // 1/2 → NUM, DIVIDE, NUM (3 tokens)
        // × → MULTIPLY (1)
        // 3 → NUM (1)
        // ÷ → DIVIDE (1)
        // 4 → NUM (1)
        // EOF (1) = 8 total
        assertEquals(8, tokens.size());
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals(Token.Type.DIVIDE, tokens.get(1).getType());
        assertEquals("/", tokens.get(1).getOriginalSymbol());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
        assertEquals(Token.Type.MULTIPLY, tokens.get(3).getType());
        assertEquals("×", tokens.get(3).getOriginalSymbol());
        assertEquals(Token.Type.NUMBER, tokens.get(4).getType());
        assertEquals(Token.Type.DIVIDE, tokens.get(5).getType());
        assertEquals("÷", tokens.get(5).getOriginalSymbol());
        assertEquals(Token.Type.NUMBER, tokens.get(6).getType());
    }

    @Test
    void lexerException_hasPositionAndErrorCode() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("x").tokenize());
        assertEquals(0, ex.getPosition());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
        assertNotNull(ex.getMessage());
        assertTrue(ex.getMessage().contains("position 0"));
    }

    @Test
    void tokenize_fraction_tokenizesAsThreeTokens() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("1/2").tokenize();
        assertEquals(4, tokens.size()); // NUM, DIVIDE, NUM, EOF
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals(Token.Type.DIVIDE, tokens.get(1).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
    }

    // ==================== L_EXT (studentAnswer) new tokens ====================

    @Test
    void tokenize_powerOperator() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("2^3").tokenize();
        // 2 NUM, ^ POWER, 3 NUM, EOF
        assertEquals(4, tokens.size());
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals(Token.Type.POWER, tokens.get(1).getType());
        assertEquals("^", tokens.get(1).getText());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
    }

    @Test
    void tokenize_percentOperator() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("50%").tokenize();
        // 50 NUM, % PERCENT, EOF
        assertEquals(3, tokens.size());
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals(Token.Type.PERCENT, tokens.get(1).getType());
        assertEquals("%", tokens.get(1).getText());
    }

    @Test
    void tokenize_percentBinary() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("50 % 200").tokenize();
        // 50 NUM, % PERCENT, 200 NUM, EOF
        assertEquals(4, tokens.size());
        assertEquals(Token.Type.NUMBER, tokens.get(0).getType());
        assertEquals(Token.Type.PERCENT, tokens.get(1).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
    }

    @Test
    void tokenize_absPipes() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("| -5 |").tokenize();
        // | PIPE, - MINUS, 5 NUM, | PIPE, EOF
        assertEquals(5, tokens.size());
        assertEquals(Token.Type.PIPE, tokens.get(0).getType());
        assertEquals(Token.Type.MINUS, tokens.get(1).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
        assertEquals(Token.Type.PIPE, tokens.get(3).getType());
    }

    @Test
    void tokenize_sqrt() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\sqrt{4}").tokenize();
        // \sqrt SQRT, { LBRACE, 4 NUM, } RBRACE, EOF
        assertEquals(5, tokens.size());
        assertEquals(Token.Type.SQRT, tokens.get(0).getType());
        assertEquals("\\sqrt", tokens.get(0).getText());
        assertEquals(Token.Type.LBRACE, tokens.get(1).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
        assertEquals(Token.Type.RBRACE, tokens.get(3).getType());
    }

    @Test
    void tokenize_sqrtWithIndex() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\sqrt[3]{8}").tokenize();
        // \sqrt SQRT, [ LBRACKET, 3 NUM, ] RBRACKET, { LBRACE, 8 NUM, } RBRACE, EOF
        assertEquals(8, tokens.size());
        assertEquals(Token.Type.SQRT, tokens.get(0).getType());
        assertEquals(Token.Type.LBRACKET, tokens.get(1).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(2).getType());
        assertEquals(Token.Type.RBRACKET, tokens.get(3).getType());
        assertEquals(Token.Type.LBRACE, tokens.get(4).getType());
        assertEquals(Token.Type.NUMBER, tokens.get(5).getType());
        assertEquals(Token.Type.RBRACE, tokens.get(6).getType());
    }

    @Test
    void tokenize_frac() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\frac{1}{2}").tokenize();
        // \frac FRAC, { LBRACE, 1 NUM, } RBRACE, { LBRACE, 2 NUM, } RBRACE, EOF
        assertEquals(8, tokens.size());
        assertEquals(Token.Type.FRAC, tokens.get(0).getType());
        assertEquals("\\frac", tokens.get(0).getText());
    }

    @Test
    void tokenize_latexTimes() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\times").tokenize();
        assertEquals(2, tokens.size());
        assertEquals(Token.Type.MULTIPLY, tokens.get(0).getType());
        assertEquals("×", tokens.get(0).getOriginalSymbol());
    }

    @Test
    void tokenize_latexCdot() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\cdot").tokenize();
        assertEquals(2, tokens.size());
        assertEquals(Token.Type.MULTIPLY, tokens.get(0).getType());
        assertEquals("·", tokens.get(0).getOriginalSymbol());
    }

    @Test
    void tokenize_latexDiv() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\div").tokenize();
        assertEquals(2, tokens.size());
        assertEquals(Token.Type.DIVIDE, tokens.get(0).getType());
        assertEquals("÷", tokens.get(0).getOriginalSymbol());
    }

    @Test
    void tokenize_absCommand() throws Lexer.LexerException {
        List<Token> tokens = new Lexer("\\abs{-3}").tokenize();
        assertEquals(6, tokens.size());
        assertEquals(Token.Type.ABS, tokens.get(0).getType());
        assertEquals("\\abs", tokens.get(0).getText());
    }

    // ==================== L_V1 (correctAnswer) - new tokens should be rejected ====================

    @Test
    void tokenize_powerOperator_inLv1_throwsException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("2^3", Lexer.Mode.L_V1).tokenize());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
    }

    @Test
    void tokenize_percentOperator_inLv1_throwsException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("50%", Lexer.Mode.L_V1).tokenize());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
    }

    @Test
    void tokenize_absPipes_inLv1_throwsException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("|5|", Lexer.Mode.L_V1).tokenize());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
    }

    @Test
    void tokenize_brackets_inLv1_throwsException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("[1]", Lexer.Mode.L_V1).tokenize());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
    }

    @Test
    void tokenize_braces_inLv1_throwsException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("{1}", Lexer.Mode.L_V1).tokenize());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
    }

    @Test
    void tokenize_sqrt_inLv1_throwsException() {
        Lexer.LexerException ex = assertThrows(Lexer.LexerException.class, () -> new Lexer("\\sqrt{4}", Lexer.Mode.L_V1).tokenize());
        assertEquals(ExpressionStudentErrorCode.UNSUPPORTED_OPERATION, ex.getErrorCode());
    }
}
