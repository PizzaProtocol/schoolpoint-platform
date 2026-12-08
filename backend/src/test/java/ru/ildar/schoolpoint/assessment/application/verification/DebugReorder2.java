package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

class DebugReorder2 {

    @Test
    void debug() {
        String from = "2*(3*4)";
        String to = "2*(4*3)";
        
        StepNormalizer normalizer = new StepNormalizer();
        ParsedStep fromStep = normalizer.normalizeStudentStep(from);
        ParsedStep toStep = normalizer.normalizeStudentStep(to);
        
        System.out.println("from: " + fromStep.getNormalizedExpression());
        System.out.println("from AST: " + fromStep.getAst());
        System.out.println("to: " + toStep.getNormalizedExpression());
        System.out.println("to AST: " + toStep.getAst());
        
        // Check structure
        if (fromStep.getAst() instanceof ChainNode fromChain) {
            System.out.println("fromChain operands: " + fromChain.getOperands());
            for (AstNode op : fromChain.getOperands()) {
                System.out.println("  operand: " + op.getClass().getSimpleName() + " = " + op);
                if (op instanceof ParenthesesNode paren) {
                    System.out.println("    inner: " + paren.getInner());
                    if (paren.getInner() instanceof ChainNode innerChain) {
                        System.out.println("    innerChain operands: " + innerChain.getOperands());
                    }
                }
            }
        }
        if (toStep.getAst() instanceof ChainNode toChain) {
            System.out.println("toChain operands: " + toChain.getOperands());
            for (AstNode op : toChain.getOperands()) {
                System.out.println("  operand: " + op.getClass().getSimpleName() + " = " + op);
                if (op instanceof ParenthesesNode paren) {
                    System.out.println("    inner: " + paren.getInner());
                    if (paren.getInner() instanceof ChainNode innerChain) {
                        System.out.println("    innerChain operands: " + innerChain.getOperands());
                    }
                }
            }
        }
    }
}
