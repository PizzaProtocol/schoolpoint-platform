package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

class DebugCombineTest3 {

    @Test
    void debugCombine() {
        String[] exprs = {
            "2*3+4*3",   // common factor 3 is second
            "3*2+3*4",   // common factor 3 is first
            "(2+4)*3",   // result with factor 3 second
            "3*(2+4)"    // result with factor 3 first
        };
        
        StepNormalizer normalizer = new StepNormalizer();
        for (String expr : exprs) {
            ParsedStep step = normalizer.normalizeStudentStep(expr);
            System.out.println(expr + " => " + step.getAst());
        }
    }
}
