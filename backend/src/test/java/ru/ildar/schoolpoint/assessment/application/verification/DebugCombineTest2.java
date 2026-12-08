package ru.ildar.schoolpoint.assessment.application.verification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.verification.model.ParsedStep;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Lexer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.Parser;

class DebugCombineTest2 {

    @Test
    void debugCombine() {
        String[] exprs = {
            "(2+4)*3",
            "3*(2+4)",
            "2*3+4*3",
            "(2+4)*3"
        };
        
        StepNormalizer normalizer = new StepNormalizer();
        for (String expr : exprs) {
            ParsedStep step = normalizer.normalizeStudentStep(expr);
            System.out.println(expr + " => " + step.getAst());
        }
    }
}
