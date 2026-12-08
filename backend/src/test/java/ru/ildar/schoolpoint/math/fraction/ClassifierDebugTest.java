package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import org.junit.jupiter.api.Test;

class ClassifierDebugTest {
    
    @Test
    void debugClassify() throws Exception {
        String[] inputs = {"12/10", "(3+4)/5"};
        for (String input : inputs) {
            Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
            Parser parser = new Parser(lexer.tokenize());
            AstNode node = parser.parse();
            
            boolean isStandalone = StandaloneFractionClassifier.isStandaloneFraction(node);
            var classification = StandaloneFractionClassifier.classifySimpleOrCompound(node);
            
            System.out.println("Input: " + input);
            System.out.println("  AST: " + node.getClass().getSimpleName());
            System.out.println("  isStandalone: " + isStandalone);
            System.out.println("  classification: " + classification);
        }
    }
}
