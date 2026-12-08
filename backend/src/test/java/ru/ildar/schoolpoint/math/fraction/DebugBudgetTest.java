package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;

class DebugBudgetTest {
    
    @Test
    void debugBudget() throws Exception {
        ResourceGuard smallGuard = new ResourceGuard(100);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append("+");
            sb.append("1");
        }
        String input = "\\frac{" + sb + "}{2}";
        Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
        Parser parser = new Parser(lexer.tokenize());
        AstNode node = parser.parse();
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, smallGuard);
        System.out.println("Input: " + input);
        System.out.println("  isSuccess: " + extracted.isSuccess());
        if (!extracted.isSuccess()) {
            System.out.println("  errorCode: " + extracted.getErrorCode().orElse(null));
        }
        
        // Try with larger budget
        ResourceGuard largeGuard = new ResourceGuard(10000);
        ExtractionResult extracted2 = FractionRawValueExtractor.tryExtract(node, largeGuard);
        System.out.println("  With large budget - isSuccess: " + extracted2.isSuccess());
        if (!extracted2.isSuccess()) {
            System.out.println("  errorCode: " + extracted2.getErrorCode().orElse(null));
        }
    }
}
