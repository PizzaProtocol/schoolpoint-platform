package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.math.BigInteger;

/**
 * Узел AST для корня n-й степени: \sqrt[n]{radicand} или \sqrt{radicand}.
 *
 * <p>Индекс n должен быть в диапазоне [2, 100]. При n=2 (квадратный корень) индекс может опускаться.
 * Семантика: точный рациональный корень через nthRoot (модель §2 спецификации math-core-extension-v1).
 */
public final class RootNode implements AstNode {

    private final AstNode radicand;
    private final AstNode index; // может быть null для квадратного корня (n=2)

    public RootNode(AstNode radicand, AstNode index) {
        this.radicand = radicand;
        this.index = index;
    }

    public AstNode getRadicand() {
        return radicand;
    }

    public AstNode getIndex() {
        return index;
    }

    public int getIndexValue() throws EvaluationException {
        if (index == null) {
            return 2; // квадратный корень по умолчанию
        }
        if (!(index instanceof NumberNode)) {
            throw new EvaluationException(
                    EvaluationErrorCode.ROOT_INDEX_NOT_INTEGER,
                    "Root index must be an integer literal");
        }
        Rational value = ((NumberNode) index).getValue();
        if (!value.isInteger()) {
            throw new EvaluationException(
                    EvaluationErrorCode.ROOT_INDEX_NOT_INTEGER,
                    "Root index must be an integer");
        }
        BigInteger indexValue = value.toBigInteger();
        // Проверка границы ДО сужения к long — скрытого переполнения нет
        if (indexValue.compareTo(BigInteger.valueOf(2)) < 0
                || indexValue.compareTo(BigInteger.valueOf(100)) > 0) {
            throw new EvaluationException(
                    EvaluationErrorCode.ROOT_INDEX_OUT_OF_RANGE,
                    "Root index n must be in [2, 100]");
        }
        return indexValue.intValue();
    }

    @Override
    public NodeType getType() {
        return NodeType.ROOT;
    }

    @Override
    public int getDepth() {
        int maxChildDepth = radicand.getDepth();
        if (index != null) {
            maxChildDepth = Math.max(maxChildDepth, index.getDepth());
        }
        return 1 + maxChildDepth;
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        RootNode other = (RootNode) obj;
        return radicand.equals(other.radicand) && 
               (index == null ? other.index == null : index.equals(other.index));
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(radicand, index);
    }

    @Override
    public String toString() {
        if (index == null) {
            return "RootNode(√" + radicand + ")";
        }
        return "RootNode(" + index + "√" + radicand + ")";
    }
}