package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.math.BigInteger;

/**
 * Узел AST для числового литерала.
 *
 * <p>Хранит точное рациональное значение числа.
 * Десятичные дроби разворачиваются точно через 10^k.
 */
public final class NumberNode implements AstNode {

    private final Rational value;
    private final String originalText;

    public NumberNode(Rational value, String originalText) {
        this.value = value;
        this.originalText = originalText;
    }

    public Rational getValue() {
        return value;
    }

    public String getOriginalText() {
        return originalText;
    }

    @Override
    public NodeType getType() {
        return NodeType.NUMBER;
    }

    @Override
    public int getDepth() {
        return 1;
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        NumberNode other = (NumberNode) obj;
        return value.equals(other.value) && originalText.equals(other.originalText);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(value, originalText);
    }

    @Override
    public String toString() {
        return "NumberNode{" + originalText + "}";
    }
}
