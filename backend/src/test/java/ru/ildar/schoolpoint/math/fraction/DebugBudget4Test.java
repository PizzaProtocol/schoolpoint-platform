package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;

class DebugBudget4Test {
    
    @Test
    void debugJ3() throws Exception {
        ResourceGuard sharedGuard = new ResourceGuard(30);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input1 = "\\frac{" + sb + "}{2}";
        
        AstNode node1 = new Parser(new Lexer(input1, Lexer.Mode.L_EXT).tokenize()).parse();
        
        ExtractionResult ef1 = FractionRawValueExtractor.tryExtract(node1, sharedGuard);
        System.out.println("ef1.isSuccess: " + ef1.isSuccess());
        if (!ef1.isSuccess()) {
            System.out.println("ef1.errorCode: " + ef1.getErrorCode().orElse(null));
        }
        System.out.println("sharedGuard remaining: " + sharedGuard.getRemainingBudget());
    }
    
    @Test
    void debugD5() throws Exception {
        ResourceGuard sharedGuard = new ResourceGuard(30);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input = "\\frac{" + sb + "}{2}";
        
        AstNode node = new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, sharedGuard);
        System.out.println("extracted.isSuccess: " + extracted.isSuccess());
        if (!extracted.isSuccess()) {
            System.out.println("extracted.errorCode: " + extracted.getErrorCode().orElse(null));
        }
        System.out.println("sharedGuard remaining: " + sharedGuard.getRemainingBudget());
    }
}
