package ru.ildar.schoolpoint.assessment.application.validation.expression.math;

import java.util.List;

/**
 * Узел AST для цепочки операций умножения и деления:
 * operand1 op1 operand2 op2 ... operandN.
 *
 * <p>Сохраняет исходную последовательность операндов и операторов без
 * преждевременной группировки (left- или right-ассоциативной).
 *
 * <p>Каждый оператор в цепочке хранится отдельно с нормализованным типом
 * ({@link BinaryOperator}) и исходным символом ({@code *}, {@code ×},
 * {@code /}, {@code ÷}). Это позволяет будущему решению PO по F-04
 * применить любую семантику группировки без потери исходной информации.
 *
 * <p>Не вводит математической семантики цепочек — только фиксирует порядок
 * операндов и операторов из исходного выражения.
 */
public final class ChainNode implements AstNode {

    private final List<ChainOperator> operators;
    private final List<AstNode> operands;

    public ChainNode(List<ChainOperator> operators, List<AstNode> operands) {
        if (operands.size() < 2) {
            throw new IllegalArgumentException("ChainNode requires at least 2 operands");
        }
        if (operators.size() != operands.size() - 1) {
            throw new IllegalArgumentException(
                    "Number of operators must be one less than number of operands");
        }
        this.operators = List.copyOf(operators);
        this.operands = List.copyOf(operands);
    }

    /**
     * Возвращает операторы цепочки в порядке их следования
     * в исходном выражении.
     */
    public List<ChainOperator> getOperators() {
        return operators;
    }

    /**
     * Возвращает операнды цепочки в порядке их следования
     * в исходном выражении.
     */
    public List<AstNode> getOperands() {
        return operands;
    }

    @Override
    public NodeType getType() {
        return NodeType.CHAIN;
    }

    @Override
    public int getDepth() {
        int maxChildDepth = 0;
        for (AstNode operand : operands) {
            maxChildDepth = Math.max(maxChildDepth, operand.getDepth());
        }
        return 1 + maxChildDepth;
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) return true;
        if (obj == null || getClass() != obj.getClass()) return false;
        ChainNode other = (ChainNode) obj;
        return operators.equals(other.operators) && operands.equals(other.operands);
    }

    @Override
    public int hashCode() {
        return java.util.Objects.hash(operators, operands);
    }

    @Override
    public String toString() {
        StringBuilder sb = new StringBuilder("ChainNode{ [");
        for (int i = 0; i < operands.size(); i++) {
            if (i > 0) {
                ChainOperator op = operators.get(i - 1);
                sb.append(" ").append(op.originalSymbol()).append(" ");
            }
            sb.append(operands.get(i));
        }
        sb.append(" ]}");
        return sb.toString();
    }
}
