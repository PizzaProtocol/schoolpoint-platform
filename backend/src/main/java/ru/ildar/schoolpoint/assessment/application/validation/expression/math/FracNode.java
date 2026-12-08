package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для LaTeX-дроби: \frac{num}{den}, \dfrac{num}{den}, \tfrac{num}{den}, \cfrac{num}{den}.
 *
 * <p>В отличие от цепочки деления в {@link ChainNode}, этот узел представляет
 * атомарную дробь, которая изолирована от внешних цепочек умножения/деления.
 * Это обеспечивает корректную изоляцию для S1 regrouping и тарификации ресурсов.
 *
 * <p>Семантика: точное деление numerator / denominator.
 */
public final class FracNode implements AstNode {

    private final AstNode numerator;
    private final AstNode denominator;

    public FracNode(AstNode numerator, AstNode denominator) {
        this.numerator = numerator;
        this.denominator = denominator;
    }

    public AstNode getNumerator() {
        return numerator;
    }

    public AstNode getDenominator() {
        return denominator;
    }

    @Override
    public NodeType getType() {
        return NodeType.FRACTION; // Will need to add this to NodeType enum
    }

    @Override
    public int getDepth() {
        return 1 + Math.max(numerator.getDepth(), denominator.getDepth());
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        FracNode other = (FracNode) obj;
        return numerator.equals(other.numerator) && denominator.equals(other.denominator);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(numerator, denominator);
    }

    @Override
    public String toString() {
        return "FracNode(" + numerator + " / " + denominator + ")";
    }
}
