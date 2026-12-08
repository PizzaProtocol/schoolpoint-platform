package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для унарной операции (+expr, -expr).
 */
public final class UnaryNode implements AstNode {

    private final UnaryOperator operator;
    private final AstNode operand;

    public UnaryNode(UnaryOperator operator, AstNode operand) {
        this.operator = operator;
        this.operand = operand;
    }

    public UnaryOperator getOperator() {
        return operator;
    }

    public AstNode getOperand() {
        return operand;
    }

    @Override
    public NodeType getType() {
        return NodeType.UNARY;
    }

    @Override
    public int getDepth() {
        return 1 + operand.getDepth();
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        UnaryNode other = (UnaryNode) obj;
        return operator == other.operator && operand.equals(other.operand);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(operator, operand);
    }

    @Override
    public String toString() {
        return "UnaryNode{" + operator + ", " + operand + "}";
    }
}
