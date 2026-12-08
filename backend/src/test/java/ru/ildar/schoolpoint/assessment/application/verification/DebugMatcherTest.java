package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.verification.model.TransitionRule;
import ru.ildar.schoolpoint.assessment.application.verification.rule.TransformationRuleRegistry;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

import java.util.Optional;

class DebugMatcherTest {

    @Test
    void debug() {
        TransitionMatcher matcher = new TransitionMatcher(new TransformationRuleRegistry());
        StepNormalizer normalizer = new StepNormalizer();
        
        String from = "2*(3+4*5)";
        String to = "2*3+2*4*5";
        
        ParsedStep fromStep = normalizer.normalizeStudentStep(from);
        ParsedStep toStep = normalizer.normalizeStudentStep(to);
        
        System.out.println("from: " + fromStep.getNormalizedExpression());
        System.out.println("from AST: " + fromStep.getAst());
        System.out.println("to: " + toStep.getNormalizedExpression());
        System.out.println("to AST: " + toStep.getAst());
        
        Optional<TransitionRule> rule = matcher.match(fromStep, toStep).getRule();
        System.out.println("Matched rule: " + rule);
    }
}
