package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для бинарной операции: left op right.
 *
 * <p>Поддерживаемые операции: + - * / × ÷
 * Порядок операций: приоритет * / × ÷ выше + -.
 *
 * <p>Поле {@code originalSymbol} хранит исходный символ оператора из
 * исходного выражения (* / × ÷). Это необходимо для будущего решения PO по
 * F-04 (семантика цепочек × ÷ /) и не вводит математической семантики на
 * этом уровне.
 *
 * <p>Для цепочек операций одного приоритета (например, a × b ÷ c) используется
 * {@link ChainNode}, который сохраняет исходную последовательность операндов
 * и операторов без преждевременной группировки.
 */
public final class BinaryNode implements AstNode {

    private final BinaryOperator operator;
    private final String originalSymbol;
    private final AstNode left;
    private final AstNode right;

    public BinaryNode(BinaryOperator operator, String originalSymbol, AstNode left, AstNode right) {
        this.operator = operator;
        this.originalSymbol = originalSymbol;
        this.left = left;
        this.right = right;
    }

    public BinaryOperator getOperator() {
        return operator;
    }

    /**
     * Возвращает исходный символ оператора из исходного выражения.
     * Возможные значения: {@code *}, {@code ×}, {@code /}, {@code ÷}.
     */
    public String getOriginalSymbol() {
        return originalSymbol;
    }

    public AstNode getLeft() {
        return left;
    }

    public AstNode getRight() {
        return right;
    }

    @Override
    public NodeType getType() {
        return NodeType.BINARY;
    }

    @Override
    public int getDepth() {
        return 1 + Math.max(left.getDepth(), right.getDepth());
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        BinaryNode other = (BinaryNode) obj;
        return operator == other.operator
                && java.util.Objects.equals(originalSymbol, other.originalSymbol)
                && left.equals(other.left)
                && right.equals(other.right);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(operator, originalSymbol, left, right);
    }

    @Override
    public String toString() {
        return "BinaryNode{" + operator + "(" + originalSymbol + "), " + left + ", " + right + "}";
    }
}
