package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;

class ExtractorDebugTest {
    
    @Test
    void debugExtract() throws Exception {
        String[] inputs = {"12/10", "\\frac{12}{10}", "-12/10", "0/5", "12/0", "(1+2)/3"};
        for (String input : inputs) {
            Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
            Parser parser = new Parser(lexer.tokenize());
            AstNode node = parser.parse();
            
            ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
            System.out.println("Input: " + input);
            System.out.println("  AST: " + node.getClass().getSimpleName());
            System.out.println("  isSuccess: " + extracted.isSuccess());
            if (!extracted.isSuccess()) {
                System.out.println("  errorCode: " + extracted.getErrorCode().orElse(null));
            } else {
                ExtractedFraction ef = extracted.getExtracted().orElseThrow();
                System.out.println("  isSimple: " + ef.isSimple());
                System.out.println("  isCompound: " + ef.isCompound());
                System.out.println("  rawFraction: " + ef.rawFraction());
                System.out.println("  originalForm: " + ef.originalForm());
            }
        }
    }
}
