package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

/**
 * Узел AST для процента: expr % или p % q.
 *
 * <p>Семантика: p % q = p * q / 100 с предварительным сокращением gcd(n_p, 100).
 */
public final class PercentNode implements AstNode {

    private final AstNode left;  // может быть null для постфиксного % (value %)
    private final AstNode right; // для p % q, или null для постфиксного %

    public PercentNode(AstNode left, AstNode right) {
        this.left = left;
        this.right = right;
    }

    public AstNode getLeft() {
        return left;
    }

    public AstNode getRight() {
        return right;
    }

    public boolean isPostfix() {
        return right == null;
    }

    @Override
    public NodeType getType() {
        return NodeType.PERCENT;
    }

    @Override
    public int getDepth() {
        int maxChildDepth = left != null ? left.getDepth() : 0;
        if (right != null) {
            maxChildDepth = Math.max(maxChildDepth, right.getDepth());
        }
        return 1 + maxChildDepth;
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        PercentNode other = (PercentNode) obj;
        return (left == null ? other.left == null : left.equals(other.left)) &&
               (right == null ? other.right == null : right.equals(other.right));
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(left, right);
    }

    @Override
    public String toString() {
        if (isPostfix()) {
            return "PercentNode(" + left + "%)";
        }
        return "PercentNode(" + left + " % " + right + ")";
    }
}