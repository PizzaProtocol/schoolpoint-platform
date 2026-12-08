package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Токен лексического анализатора.
 */
public final class Token {

    public enum Type {
        // L_v1 базовые
        NUMBER,
        PLUS,
        MINUS,
        MULTIPLY,
        DIVIDE,
        LPAREN,
        RPAREN,
        EOF,

        // L_ext расширения (math-core-extension-v1)
        POWER,          // ^
        SQRT,           // \sqrt
        FRAC,           // \frac, \dfrac, \tfrac, \cfrac
        ABS,            // \abs
        PIPE,           // |...|
        PERCENT,        // %
        LEFT,           // \left
        RIGHT,          // \right
        LBRACKET,       // [
        RBRACKET,       // ]
        LBRACE,         // {
        RBRACE          // }
    }

    private final Type type;
    private final String text;
    private final int startPos;
    private final int endPos;
    private final Rational numberValue; // только для NUMBER
    private final String originalSymbol; // исходный символ оператора для MULTIPLY/DIVIDE

    public Token(Type type, String text, int startPos, int endPos) {
        this(type, text, startPos, endPos, null, null);
    }

    public Token(Type type, String text, int startPos, int endPos, Rational numberValue) {
        this(type, text, startPos, endPos, numberValue, null);
    }

    public Token(Type type, String text, int startPos, int endPos, Rational numberValue, String originalSymbol) {
        this.type = type;
        this.text = text;
        this.startPos = startPos;
        this.endPos = endPos;
        this.numberValue = numberValue;
        this.originalSymbol = originalSymbol;
    }

    public Type getType() {
        return type;
    }

    public String getText() {
        return text;
    }

    public int getStartPos() {
        return startPos;
    }

    public int getEndPos() {
        return endPos;
    }

    public Rational getNumberValue() {
        return numberValue;
    }

    /**
     * Возвращает исходный символ оператора для токенов MULTIPLY и DIVIDE.
     * Для MULTIPLY: {@code *}, {@code ×}, {@code \times}, {@code \cdot}.
     * Для DIVIDE: {@code /}, {@code ÷}, {@code \div}.
     * Для остальных типов токенов возвращает {@code null}.
     */
    public String getOriginalSymbol() {
        return originalSymbol;
    }

    @Override
    public String toString() {
        if (type == Type.NUMBER) {
            return "Token{" + type + ", " + text + "}";
        }
        if (originalSymbol != null) {
            return "Token{" + type + ", " + originalSymbol + "}";
        }
        return "Token{" + type + "}";
    }
}
