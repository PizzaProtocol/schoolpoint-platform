package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionStudentErrorCode;

/**
 * Лексический анализатор для языка L_v1 и расширения L_ext (math-core-extension-v1).
 *
 * <p>Режимы работы:
 * <ul>
 *   <li>{@link Mode#L_V1} — строгий whitelist для `correctAnswer` (только L_v1)</li>
 *   <li>{@link Mode#L_EXT} — расширенный синтаксис для `studentAnswer` (L_ext)</li>
 * </ul>
 *
 * <p>Распознаёт для L_v1:
 * <ul>
 *   <li>Числа: целые и десятичные (точно через 10^k)</li>
 *   <li>Операторы: + - * / × ÷ −</li>
 *   <li>Скобки: ( )</li>
 * </ul>
 *
 * <p>Распознаёт для L_ext (studentAnswer):
 * <ul>
 *   <li>Степень: ^</li>
 *   <li>Корень: \sqrt, \sqrt[n]</li>
 *   <li>Модуль: |...|, abs(...)</li>
 *   <li>Процент: %</li>
 *   <li>LaTeX-команды: \frac, \dfrac, \tfrac, \cfrac, \times, \cdot, \div</li>
 *   <li>Разделители: \left(...\right), \left[...\right], \left\|...\right\|, {...}, [...]</li>
 * </ul>
 *
 * <p>Ограничения:
 * <ul>
 *   <li>Максимальная длина входной строки после trim(): 1000 символов</li>
 * </ul>
 *
 * <p>Позиции токенов соответствуют исходной строке (до trim()).
 */
public final class Lexer {

    public static final int MAX_INPUT_LENGTH = 1000;

    /**
     * Режим работы лексера.
     */
    public enum Mode {
        /** Строгий whitelist L_v1 для correctAnswer (EXPRESSION v1). */
        L_V1,
        /** Расширенный синтаксис L_ext для studentAnswer (math-core-extension-v1). */
        L_EXT
    }

    private final String input;
    private final String trimmed;
    private final int offset; // количество ведущих пробельных символов в исходной строке
    private int position; // позиция в trimmed строке
    private final List<Token> tokens;
    private final Mode mode;

    public Lexer(String input) {
        this(input, Mode.L_EXT); // по умолчанию L_EXT для studentAnswer
    }

    public Lexer(String input, Mode mode) {
        this.input = input;
        this.trimmed = input.trim();
        this.mode = mode;

        // Вычисляем offset: индекс первого не-пробельного символа в исходной строке
        int firstNonWhitespace = 0;
        while (firstNonWhitespace < input.length()
                && Character.isWhitespace(input.charAt(firstNonWhitespace))) {
            firstNonWhitespace++;
        }
        this.offset = firstNonWhitespace;

        this.position = 0;
        this.tokens = new ArrayList<>();
    }

    /**
     * Токенизирует входную строку.
     *
     * @return список токенов (последний токен — EOF)
     * @throws LexerException если вход некорректен
     */
    public List<Token> tokenize() throws LexerException {
        if (trimmed.length() > MAX_INPUT_LENGTH) {
            throw new LexerException(
                    "Input length exceeds " + MAX_INPUT_LENGTH + " characters after trim",
                    0,
                    ExpressionStudentErrorCode.EXPRESSION_TOO_LONG
            );
        }

        while (position < trimmed.length()) {
            char ch = trimmed.charAt(position);
            int absPos = offset + position; // позиция в исходной строке

            if (Character.isWhitespace(ch)) {
                position++;
                continue;
            }

            if (Character.isDigit(ch)) {
                tokenizeNumber();
                continue;
            }

            // LaTeX команды (начинаются с \) — только в L_EXT
            if (ch == '\\') {
                if (mode == Mode.L_V1) {
                    throw new LexerException(
                            "LaTeX commands not allowed in L_v1 mode",
                            absPos,
                            ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                    );
                }
                tokenizeLatexCommand(absPos);
                continue;
            }

            // Модуль: |...| или \|...\| (Left/Right pipes) — только в L_EXT
            if (ch == '|') {
                if (mode == Mode.L_V1) {
                    throw new LexerException(
                            "Absolute value pipes not allowed in L_v1 mode",
                            absPos,
                            ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                    );
                }
                tokens.add(new Token(Token.Type.PIPE, "|", absPos, absPos + 1));
                position++;
                continue;
            }

            // Процент — только в L_EXT
            if (ch == '%') {
                if (mode == Mode.L_V1) {
                    throw new LexerException(
                            "Percent operator not allowed in L_v1 mode",
                            absPos,
                            ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                    );
                }
                tokens.add(new Token(Token.Type.PERCENT, "%", absPos, absPos + 1));
                position++;
                continue;
            }

            // Степень — только в L_EXT
            if (ch == '^') {
                if (mode == Mode.L_V1) {
                    throw new LexerException(
                            "Power operator not allowed in L_v1 mode",
                            absPos,
                            ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                    );
                }
                tokens.add(new Token(Token.Type.POWER, "^", absPos, absPos + 1));
                position++;
                continue;
            }

            // Скобки [ ] { } — только в L_EXT
            if (ch == '[' || ch == ']' || ch == '{' || ch == '}') {
                if (mode == Mode.L_V1) {
                    throw new LexerException(
                            "Brackets/braces not allowed in L_v1 mode",
                            absPos,
                            ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                    );
                }
                switch (ch) {
                    case '[':
                        tokens.add(new Token(Token.Type.LBRACKET, "[", absPos, absPos + 1));
                        break;
                    case ']':
                        tokens.add(new Token(Token.Type.RBRACKET, "]", absPos, absPos + 1));
                        break;
                    case '{':
                        tokens.add(new Token(Token.Type.LBRACE, "{", absPos, absPos + 1));
                        break;
                    case '}':
                        tokens.add(new Token(Token.Type.RBRACE, "}", absPos, absPos + 1));
                        break;
                }
                position++;
                continue;
            }

            switch (ch) {
                case '+':
                    tokens.add(new Token(Token.Type.PLUS, "+", absPos, absPos + 1));
                    position++;
                    break;
                case '-':
                    tokens.add(new Token(Token.Type.MINUS, "-", absPos, absPos + 1));
                    position++;
                    break;
                case '−':
                    tokens.add(new Token(Token.Type.MINUS, "−", absPos, absPos + 1));
                    position++;
                    break;
                case '*':
                    tokens.add(new Token(Token.Type.MULTIPLY, "*", absPos, absPos + 1, null, "*"));
                    position++;
                    break;
                case '/':
                    tokens.add(new Token(Token.Type.DIVIDE, "/", absPos, absPos + 1, null, "/"));
                    position++;
                    break;
                case '×':
                    tokens.add(new Token(Token.Type.MULTIPLY, "×", absPos, absPos + 1, null, "×"));
                    position++;
                    break;
                case '÷':
                    tokens.add(new Token(Token.Type.DIVIDE, "÷", absPos, absPos + 1, null, "÷"));
                    position++;
                    break;
                case '(':
                    tokens.add(new Token(Token.Type.LPAREN, "(", absPos, absPos + 1));
                    position++;
                    break;
                case ')':
                    tokens.add(new Token(Token.Type.RPAREN, ")", absPos, absPos + 1));
                    position++;
                    break;
                default:
                    throw new LexerException(
                            "Unexpected character: '" + ch + "'",
                            absPos,
                            isUnsupportedOperationCharacter(ch)
                                    ? ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                                    : ExpressionStudentErrorCode.UNEXPECTED_TOKEN
                    );
            }
        }

        tokens.add(new Token(Token.Type.EOF, "", offset + trimmed.length(), offset + trimmed.length()));
        return tokens;
    }

    private void tokenizeLatexCommand(int absPos) throws LexerException {
        int start = position;
        position++; // пропускаем '\'

        if (position >= trimmed.length() || !Character.isLetter(trimmed.charAt(position))) {
            throw new LexerException(
                    "Invalid LaTeX command: '\\' not followed by letter",
                    absPos,
                    ExpressionStudentErrorCode.UNEXPECTED_TOKEN
            );
        }

        StringBuilder cmd = new StringBuilder();
        while (position < trimmed.length() && Character.isLetter(trimmed.charAt(position))) {
            cmd.append(trimmed.charAt(position));
            position++;
        }

        String command = cmd.toString();
        int endPos = offset + position;

        // Поддерживаемые LaTeX команды
        switch (command) {
            case "sqrt":
                tokens.add(new Token(Token.Type.SQRT, "\\sqrt", absPos, endPos));
                break;
            case "frac":
            case "dfrac":
            case "tfrac":
            case "cfrac":
                tokens.add(new Token(Token.Type.FRAC, "\\" + command, absPos, endPos));
                break;
            case "times":
                tokens.add(new Token(Token.Type.MULTIPLY, "\\times", absPos, endPos, null, "×"));
                break;
            case "cdot":
                tokens.add(new Token(Token.Type.MULTIPLY, "\\cdot", absPos, endPos, null, "·"));
                break;
            case "div":
                tokens.add(new Token(Token.Type.DIVIDE, "\\div", absPos, endPos, null, "÷"));
                break;
            case "left":
                tokens.add(new Token(Token.Type.LEFT, "\\left", absPos, endPos));
                break;
            case "right":
                tokens.add(new Token(Token.Type.RIGHT, "\\right", absPos, endPos));
                break;
            case "abs":
                tokens.add(new Token(Token.Type.ABS, "\\abs", absPos, endPos));
                break;
            default:
                throw new LexerException(
                        "Unsupported LaTeX command: '\\" + command + "'",
                        absPos,
                        ExpressionStudentErrorCode.UNSUPPORTED_OPERATION
                );
        }
    }

    private void tokenizeNumber() throws LexerException {
        int start = position;
        boolean hasDecimal = false;

        while (position < trimmed.length()) {
            char ch = trimmed.charAt(position);
            if (Character.isDigit(ch)) {
                position++;
            } else if (ch == '.' && !hasDecimal) {
                hasDecimal = true;
                position++;
            } else {
                break;
            }
        }

        String text = trimmed.substring(start, position);
        int absStart = offset + start;
        try {
            Rational value = Rational.parse(text);
            tokens.add(new Token(Token.Type.NUMBER, text, absStart, absStart + text.length(), value));
        } catch (NumberFormatException e) {
            throw new LexerException(
                    "Invalid numeric literal: '" + text + "'",
                    absStart,
                    ExpressionStudentErrorCode.INVALID_FRACTION,
                    e
            );
        }
    }

    /**
     * Проверяет, является ли символ символом неподдерживаемой операции
     * (буква/переменная).
     */
    private static boolean isUnsupportedOperationCharacter(char ch) {
        return Character.isLetter(ch);
    }

    /**
     * Исключение лексического анализа с указанием позиции и типизированным кодом ошибки.
     */
    public static class LexerException extends Exception {
        private final int position;
        private final ExpressionStudentErrorCode errorCode;
        private final Throwable cause;

        public LexerException(String message, int position, ExpressionStudentErrorCode errorCode) {
            this(message, position, errorCode, null);
        }

        public LexerException(String message, int position, ExpressionStudentErrorCode errorCode, Throwable cause) {
            super(message + " at position " + position, cause);
            this.position = position;
            this.errorCode = errorCode;
            this.cause = cause;
        }

        public int getPosition() {
            return position;
        }

        /**
         * Возвращает типизированный код ошибки ученика.
         */
        public ExpressionStudentErrorCode getErrorCode() {
            return errorCode;
        }

        /**
         * Возвращает причину исключения, если есть.
         */
        public Throwable getCause() {
            return cause;
        }
    }
}