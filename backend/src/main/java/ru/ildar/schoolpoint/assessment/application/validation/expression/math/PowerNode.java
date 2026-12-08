package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для возведения в степень: base ^ exponent.
 *
 * <p>Операция pow(base, exponent) с ограничением |exponent| <= 4096.
 * Проверка лимита выполняется до вычисления.
 */
public final class PowerNode implements AstNode {

    private final AstNode base;
    private final AstNode exponent;

    public PowerNode(AstNode base, AstNode exponent) {
        this.base = base;
        this.exponent = exponent;
    }

    public AstNode getBase() {
        return base;
    }

    public AstNode getExponent() {
        return exponent;
    }

    @Override
    public NodeType getType() {
        return NodeType.POWER;
    }

    @Override
    public int getDepth() {
        return 1 + Math.max(base.getDepth(), exponent.getDepth());
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        PowerNode other = (PowerNode) obj;
        return base.equals(other.base) && exponent.equals(other.exponent);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(base, exponent);
    }

    @Override
    public String toString() {
        return "PowerNode(" + base + " ^ " + exponent + ")";
    }
}