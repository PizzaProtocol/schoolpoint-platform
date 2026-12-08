package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

import java.util.Optional;

class DebugCombineTest {

    @Test
    void debugCombine() {
        String from = "5*2+5*3";
        String to = "5*(2+3)";
        
        StepNormalizer normalizer = new StepNormalizer();
        ParsedStep fromStep = normalizer.normalizeStudentStep(from);
        ParsedStep toStep = normalizer.normalizeStudentStep(to);
        
        System.out.println("from: " + fromStep.getNormalizedExpression());
        System.out.println("from AST: " + fromStep.getAst());
        System.out.println("to: " + toStep.getNormalizedExpression());
        System.out.println("to AST: " + toStep.getAst());
        
        // Check combine like terms
        TransitionMatcher matcher = new TransitionMatcher(new TransformationRuleRegistry());
        Optional<TransitionRule> rule = matcher.match(fromStep, toStep).getRule();
        System.out.println("Matched rule: " + rule);
    }
}
