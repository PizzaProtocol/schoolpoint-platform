package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для скобок: (expr).
 *
 * <p>Сохраняет структуру скобок для точного восстановления исходной структуры.
 * Не влияет на порядок вычислений (Evaluator учитывает структуру дерева).
 */
public final class ParenthesesNode implements AstNode {

    private final AstNode inner;

    public ParenthesesNode(AstNode inner) {
        this.inner = inner;
    }

    public AstNode getInner() {
        return inner;
    }

    @Override
    public NodeType getType() {
        return NodeType.PARENTHESES;
    }

    @Override
    public int getDepth() {
        return 1 + inner.getDepth();
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        ParenthesesNode other = (ParenthesesNode) obj;
        return inner.equals(other.inner);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(inner);
    }

    @Override
    public String toString() {
        return "ParenthesesNode{" + inner + "}";
    }
}
