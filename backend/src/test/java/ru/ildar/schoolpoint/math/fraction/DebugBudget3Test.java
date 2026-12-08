package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;

class DebugBudget3Test {
    
    @Test
    void debugJ3Propagation() throws Exception {
        ResourceGuard extractGuard = new ResourceGuard(10000);
        ResourceGuard evalGuard = new ResourceGuard(30);
        
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input1 = "\\frac{" + sb + "}{2}";
        String input2 = "\\frac{2+2+2+2+2+2+2+2+2+2}{3}";
        
        AstNode node1 = new Parser(new Lexer(input1, Lexer.Mode.L_EXT).tokenize()).parse();
        AstNode node2 = new Parser(new Lexer(input2, Lexer.Mode.L_EXT).tokenize()).parse();
        
        ExtractionResult ef1 = FractionRawValueExtractor.tryExtract(node1, extractGuard);
        System.out.println("ef1: " + ef1.isSuccess());
        
        // First eval
        try {
            Rational v1 = Evaluator.evaluate(ef1.getExtracted().orElseThrow().divisionNode(), evalGuard);
            System.out.println("First eval: " + v1 + ", remaining: " + evalGuard.getRemainingBudget());
        } catch (EvaluationException e) {
            System.out.println("First eval exception: " + e.getErrorCode() + ", remaining: " + evalGuard.getRemainingBudget());
        }
        
        ExtractionResult ef2 = FractionRawValueExtractor.tryExtract(node2, extractGuard);
        System.out.println("ef2: " + ef2.isSuccess());
        
        // Second eval
        try {
            Rational v2 = Evaluator.evaluate(ef2.getExtracted().orElseThrow().divisionNode(), evalGuard);
            System.out.println("Second eval: " + v2 + ", remaining: " + evalGuard.getRemainingBudget());
        } catch (EvaluationException e) {
            System.out.println("Second eval exception: " + e.getErrorCode() + ", remaining: " + evalGuard.getRemainingBudget());
        }
    }
    
    @Test
    void debugD5FastFail() throws Exception {
        // В одном вызове analyze() с двумя compound дробями
        String inputMulti = "\\frac{1+1+1+1+1+1+1+1+1+1+1+1+1+1+1}{2} + \\frac{2+3}{5}";
        AstNode nodeMulti = new Parser(new Lexer(inputMulti, Lexer.Mode.L_EXT).tokenize()).parse();
        
        var results = FractionFormAnalyzer.analyze(nodeMulti);
        System.out.println("Results: " + results.size());
        for (int i = 0; i < results.size(); i++) {
            var r = results.get(i);
            if (r instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult cr) {
                System.out.println("  Result " + i + ": " + cr.analysis().getStatus() + ", value: " + cr.analysis().getValue());
            }
        }
    }
}
