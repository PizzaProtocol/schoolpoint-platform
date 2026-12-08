package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

import java.util.List;
import java.util.Optional;

class DebugMatcherTest2 {

    @Test
    void debugDistributiveExpand() {
        String from = "2*(3+4*5)";
        String to = "2*3+2*4*5";
        
        StepNormalizer normalizer = new StepNormalizer();
        ParsedStep fromStep = normalizer.normalizeStudentStep(from);
        ParsedStep toStep = normalizer.normalizeStudentStep(to);
        
        AstNode fromAst = fromStep.getAst();
        AstNode toAst = toStep.getAst();
        
        // Check from is ChainNode
        if (!(fromAst instanceof ChainNode fromChain)) {
            System.out.println("from is not ChainNode");
            return;
        }
        System.out.println("from is ChainNode: " + fromChain);
        
        // Check has multiply
        boolean hasMultiply = fromChain.getOperators().stream()
                .anyMatch(op -> op.operator() == BinaryOperator.MULTIPLY);
        System.out.println("hasMultiply: " + hasMultiply);
        
        // Find paren with sum
        Optional<ParenthesesNode> parenOperand = findParenWithSum(fromChain);
        System.out.println("parenOperand: " + parenOperand);
        
        if (parenOperand.isPresent()) {
            ParenthesesNode paren = parenOperand.get();
            System.out.println("paren.inner: " + paren.getInner());
            if (paren.getInner() instanceof BinaryNode sumNode) {
                System.out.println("sumNode: " + sumNode);
                System.out.println("sumNode operator: " + sumNode.getOperator());
                System.out.println("sumNode left: " + sumNode.getLeft());
                System.out.println("sumNode right: " + sumNode.getRight());
                
                // Get other operands
                List<AstNode> commonFactors = getOtherOperands(fromChain, paren);
                System.out.println("commonFactors: " + commonFactors);
                
                // Check to
                if (toAst instanceof BinaryNode toSum) {
                    System.out.println("toSum: " + toSum);
                    System.out.println("toSum operator: " + toSum.getOperator());
                    System.out.println("toSum left: " + toSum.getLeft());
                    System.out.println("toSum right: " + toSum.getRight());
                    
                    // Check left term
                    boolean leftMatch = matchesDistributedTermDebug(toSum.getLeft(), commonFactors, sumNode.getLeft());
                    System.out.println("leftMatch: " + leftMatch);
                    
                    boolean rightMatch = matchesDistributedTermDebug(toSum.getRight(), commonFactors, sumNode.getRight());
                    System.out.println("rightMatch: " + rightMatch);
                }
            }
        }
    }
    
    private Optional<ParenthesesNode> findParenWithSum(ChainNode chain) {
        for (AstNode operand : chain.getOperands()) {
            if (operand instanceof ParenthesesNode paren) {
                AstNode inner = paren.getInner();
                if (inner instanceof BinaryNode bin) {
                    if (bin.getOperator() == BinaryOperator.PLUS || bin.getOperator() == BinaryOperator.MINUS) {
                        return Optional.of(paren);
                    }
                }
            }
        }
        return Optional.empty();
    }
    
    private List<AstNode> getOtherOperands(ChainNode chain, ParenthesesNode exclude) {
        return chain.getOperands().stream()
                .filter(op -> op != exclude)
                .toList();
    }
    
    private boolean matchesDistributedTermDebug(AstNode term, List<AstNode> commonFactors, AstNode summand) {
        System.out.println("  Checking term: " + term);
        System.out.println("  commonFactors: " + commonFactors);
        System.out.println("  expected summand: " + summand);
        
        if (!(term instanceof ChainNode termChain)) {
            System.out.println("  term is not ChainNode");
            return false;
        }
        System.out.println("  termChain operands: " + termChain.getOperands());
        
        List<AstNode> remainingOperands = new java.util.ArrayList<>(termChain.getOperands());
        for (AstNode factor : commonFactors) {
            boolean found = remainingOperands.removeIf(op -> astStructuralEquals(op, factor));
            System.out.println("  removing factor " + factor + ": found=" + found + ", remaining=" + remainingOperands);
            if (!found) {
                return false;
            }
        }
        
        System.out.println("  final remaining: " + remainingOperands);
        if (remainingOperands.size() != 1) {
            return false;
        }
        
        boolean eq = astStructuralEquals(remainingOperands.get(0), summand);
        System.out.println("  structural equals with summand: " + eq);
        return eq;
    }
    
    private boolean astStructuralEquals(AstNode a, AstNode b) {
        if (a == b) return true;
        if (a == null || b == null) return false;
        if (a.getClass() != b.getClass()) return false;

        return switch (a.getType()) {
            case NUMBER -> {
                NumberNode na = (NumberNode) a;
                NumberNode nb = (NumberNode) b;
                yield na.getValue().equals(nb.getValue());
            }
            case UNARY -> {
                UnaryNode ua = (UnaryNode) a;
                UnaryNode ub = (UnaryNode) b;
                yield ua.getOperator() == ub.getOperator()
                        && astStructuralEquals(ua.getOperand(), ub.getOperand());
            }
            case BINARY -> {
                BinaryNode ba = (BinaryNode) a;
                BinaryNode bb = (BinaryNode) b;
                yield ba.getOperator() == bb.getOperator()
                        && astStructuralEquals(ba.getLeft(), bb.getLeft())
                        && astStructuralEquals(ba.getRight(), bb.getRight());
            }
            case CHAIN -> {
                ChainNode ca = (ChainNode) a;
                ChainNode cb = (ChainNode) b;
                if (ca.getOperators().size() != cb.getOperators().size()) yield false;
                if (ca.getOperands().size() != cb.getOperands().size()) yield false;
                for (int i = 0; i < ca.getOperators().size(); i++) {
                    if (ca.getOperators().get(i).operator() != cb.getOperators().get(i).operator()) yield false;
                }
                for (int i = 0; i < ca.getOperands().size(); i++) {
                    if (!astStructuralEquals(ca.getOperands().get(i), cb.getOperands().get(i))) yield false;
                }
                yield true;
            }
            case PARENTHESES -> {
                ParenthesesNode pa = (ParenthesesNode) a;
                ParenthesesNode pb = (ParenthesesNode) b;
                yield astStructuralEquals(pa.getInner(), pb.getInner());
            }
            default -> throw new IllegalStateException("Unknown NodeType: " + a.getType());
        };
    }
}
