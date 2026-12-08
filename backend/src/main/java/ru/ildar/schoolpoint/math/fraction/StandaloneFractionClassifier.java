package ru.ildar.schoolpoint.math.fraction;
import java.util.List;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.BinaryOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ChainOperator;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.FracNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.NumberNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.ParenthesesNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.UnaryOperator;

/**
 * Классификатор standalone-дробей (J1/J2/K2).
 * 
 * <p>Два независимых понятия:
 * <ul>
 *   <li>{@code isStandaloneFraction(node)} — структурная единица: деление с двумя операндами
 *       после снятия внешних знаков (J1). FracNode всегда standalone (K2).</li>
 *   <li>{@code classifySimpleOrCompound(node)} — SIMPLE (оба операнда простые) 
 *       vs COMPOUND (иначе).</li>
 * </ul>
 * 
 * <p>Compound-дроби попадают в анализ как CompoundFractionAnalysis (не отбрасываются).
 */
public final class StandaloneFractionClassifier {
    
    private static final UnwrapOuterSignsVisitor UNWRAP_VISITOR = new UnwrapOuterSignsVisitor();
    private static final IsSimpleOperandVisitor SIMPLE_OPERAND_VISITOR = new IsSimpleOperandVisitor();
    
    private StandaloneFractionClassifier() {}
    
    /**
     * Проверяет, является ли узел standalone-дробью (J1/J2/K2).
     * 
     * @param node узел AST
     * @return true если после unwrapOuterSigns корень — ровно одно деление 
     *         (BinaryNode с DIVIDE) с двумя не-null операндами ИЛИ FracNode
     */
    public static boolean isStandaloneFraction(AstNode node) {
        if (node == null) return false;
        
        UnwrapResult uw = UNWRAP_VISITOR.visit(node);
        AstNode inner = uw.innerNode();
        
        // FracNode всегда standalone (K2)
        if (inner instanceof FracNode) {
            return true;
        }
        
        // BinaryNode с DIVIDE (L_V1 — потенциальная standalone-дробь)
        if (inner instanceof BinaryNode bin) {
            return bin.getOperator() == BinaryOperator.DIVIDE 
                && bin.getLeft() != null 
                && bin.getRight() != null;
        }
        
        // ChainNode с одним DIVIDE и двумя операндами (L_EXT — допустимая standalone-дробь)
        if (inner instanceof ChainNode chain) {
            return isAcceptableChainFraction(chain);
        }
        
        return false;
    }
    
    /**
     * Проверяет, является ли ChainNode допустимой standalone-дробью:
     * ровно 2 операнда и один оператор DIVIDE.
     * 12/10 — да, 12/10/2 — нет (3 операнда), 2*12/10 — нет (MULTIPLY).
     */
    static boolean isAcceptableChainFraction(ChainNode chain) {
        List<ChainOperator> ops = chain.getOperators();
        List<AstNode> operands = chain.getOperands();
        
        return operands.size() == 2 
            && ops.size() == 1 
            && ops.get(0).operator() == BinaryOperator.DIVIDE;
    }
    
    /**
     * Классифицирует standalone-дробь на SIMPLE или COMPOUND (J2/K2).
     * 
     * <p>Предполагается: node уже прошёл isStandaloneFraction(node) == true.
     * 
     * @param node standalone узел дроби
     * @return SIMPLE если оба операнда простые (isSimpleOperand с учётом UnaryNode), 
     *         иначе COMPOUND
     */
    public static Classification classifySimpleOrCompound(AstNode node) {
        if (node == null) return Classification.COMPOUND;
        
        UnwrapResult uw = UNWRAP_VISITOR.visit(node);
        AstNode inner = uw.innerNode();
        
        if (inner instanceof FracNode frac) {
            // FracNode: SIMPLE если оба операнда простые
            boolean numSimple = SIMPLE_OPERAND_VISITOR.visit(frac.getNumerator());
            boolean denSimple = SIMPLE_OPERAND_VISITOR.visit(frac.getDenominator());
            return (numSimple && denSimple) ? Classification.SIMPLE : Classification.COMPOUND;
        }
        
        if (inner instanceof BinaryNode bin) {
            boolean leftSimple = SIMPLE_OPERAND_VISITOR.visit(bin.getLeft());
            boolean rightSimple = SIMPLE_OPERAND_VISITOR.visit(bin.getRight());
            return (leftSimple && rightSimple) ? Classification.SIMPLE : Classification.COMPOUND;
        }
        
        if (inner instanceof ChainNode chain && isAcceptableChainFraction(chain)) {
            List<AstNode> operands = chain.getOperands();
            boolean leftSimple = SIMPLE_OPERAND_VISITOR.visit(operands.get(0));
            boolean rightSimple = SIMPLE_OPERAND_VISITOR.visit(operands.get(1));
            return (leftSimple && rightSimple) ? Classification.SIMPLE : Classification.COMPOUND;
        }
        
        // Не должно случиться для standalone-дробей
        return Classification.COMPOUND;
    }
    
    /**
     * Классификация операндов дроби.
     */
    public enum Classification {
        SIMPLE,
        COMPOUND
    }
}
