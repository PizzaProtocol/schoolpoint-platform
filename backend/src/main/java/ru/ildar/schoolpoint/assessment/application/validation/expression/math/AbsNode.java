package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для модуля: |expr| или abs(expr).
 *
 * <p>Поддерживает флаг R-ABS-ADJ (prevEndedWithBareAbs):
 * устанавливается только когда предыдущий значимый фрагмент закончился "голым" модулем
 * (abs без постфиксных операций ^ или %).
 */
public final class AbsNode implements AstNode {

    private final AstNode operand;

    public AbsNode(AstNode operand) {
        this.operand = operand;
    }

    public AstNode getOperand() {
        return operand;
    }

    @Override
    public NodeType getType() {
        return NodeType.ABS;
    }

    @Override
    public int getDepth() {
        return 1 + operand.getDepth();
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        AbsNode other = (AbsNode) obj;
        return operand.equals(other.operand);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(operand);
    }

    @Override
    public String toString() {
        return "AbsNode(|" + operand + "|)";
    }
}