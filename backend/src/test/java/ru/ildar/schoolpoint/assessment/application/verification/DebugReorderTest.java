package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

import java.util.List;

class DebugReorderTest {

    @Test
    void debugReorder() {
        String from = "2-3+4";
        String to = "4+2-3";
        
        StepNormalizer normalizer = new StepNormalizer();
        ParsedStep fromStep = normalizer.normalizeStudentStep(from);
        ParsedStep toStep = normalizer.normalizeStudentStep(to);
        
        System.out.println("from: " + fromStep.getNormalizedExpression());
        System.out.println("from AST: " + fromStep.getAst());
        System.out.println("to: " + toStep.getNormalizedExpression());
        System.out.println("to AST: " + toStep.getAst());
        
        // Check flattening
        if (fromStep.getAst() instanceof BinaryNode fromSum) {
            List<AstNode> flatFrom = flattenSum(fromSum);
            System.out.println("flat from: " + flatFrom);
        }
        if (toStep.getAst() instanceof BinaryNode toSum) {
            List<AstNode> flatTo = flattenSum(toSum);
            System.out.println("flat to: " + flatTo);
        }
    }
    
    private List<AstNode> flattenSum(BinaryNode sum) {
        List<AstNode> result = new java.util.ArrayList<>();
        collectSumTerms(sum, result);
        return result;
    }

    private void collectSumTerms(BinaryNode node, List<AstNode> result) {
        if (node.getOperator() == BinaryOperator.PLUS || node.getOperator() == BinaryOperator.MINUS) {
            collectSumTermsRecursive(node.getLeft(), result);
            collectSumTermsRecursive(node.getRight(), result);
        } else {
            result.add(node);
        }
    }

    private void collectSumTermsRecursive(AstNode node, List<AstNode> result) {
        if (node instanceof BinaryNode bin && (bin.getOperator() == BinaryOperator.PLUS || bin.getOperator() == BinaryOperator.MINUS)) {
            collectSumTermsRecursive(bin.getLeft(), result);
            collectSumTermsRecursive(bin.getRight(), result);
        } else {
            result.add(node);
        }
    }
}
