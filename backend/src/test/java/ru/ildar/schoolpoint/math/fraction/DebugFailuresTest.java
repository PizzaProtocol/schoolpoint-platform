package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;

class DebugFailuresTest {
    
    @Test
    void debugJ6G4() throws Exception {
        String input = "\\frac{12}{10}";
        Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
        Parser parser = new Parser(lexer.tokenize());
        AstNode node = parser.parse();
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
        System.out.println("Input: " + input);
        System.out.println("  isSuccess: " + extracted.isSuccess());
        if (extracted.isSuccess()) {
            ExtractedFraction ef = extracted.getExtracted().orElseThrow();
            RawFraction raw = ef.rawFraction();
            System.out.println("  originalNum: " + raw.originalNumerator());
            System.out.println("  originalDen: " + raw.originalDenominator());
            System.out.println("  normNum: " + raw.normalizedNumerator());
            System.out.println("  normDen: " + raw.normalizedDenominator());
            System.out.println("  isReducible: " + raw.isReducible());
            System.out.println("  isZero: " + raw.isZero());
        }
    }
    
    @Test
    void debugZero() throws Exception {
        String input = "\\frac{0}{5}";
        Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
        Parser parser = new Parser(lexer.tokenize());
        AstNode node = parser.parse();
        
        ExtractionResult extracted = FractionRawValueExtractor.tryExtract(node, new ResourceGuard());
        System.out.println("Input: " + input);
        System.out.println("  isSuccess: " + extracted.isSuccess());
        if (extracted.isSuccess()) {
            ExtractedFraction ef = extracted.getExtracted().orElseThrow();
            RawFraction raw = ef.rawFraction();
            System.out.println("  originalNum: " + raw.originalNumerator());
            System.out.println("  originalDen: " + raw.originalDenominator());
            System.out.println("  normNum: " + raw.normalizedNumerator());
            System.out.println("  normDen: " + raw.normalizedDenominator());
            System.out.println("  normalizedValue: " + raw.normalizedValue());
            System.out.println("  isReducible: " + raw.isReducible());
            System.out.println("  isZero: " + raw.isZero());
            SimpleFractionAnalysis analysis = new SimpleFractionAnalysis(raw, ef.originalForm());
            System.out.println("  analysis.isZero: " + analysis.isZero());
            System.out.println("  analysis.isReducible: " + analysis.isReducible());
        }
    }
    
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
        if (extracted.isSuccess()) {
            ExtractedFraction ef = extracted.getExtracted().orElseThrow();
            System.out.println("  isCompound: " + ef.isCompound());
            try {
                Rational value = Evaluator.evaluate(ef.divisionNode(), smallGuard);
                System.out.println("  Evaluated: " + value);
            } catch (EvaluationException e) {
                System.out.println("  Exception: " + e.getErrorCode());
            }
        }
    }
}
