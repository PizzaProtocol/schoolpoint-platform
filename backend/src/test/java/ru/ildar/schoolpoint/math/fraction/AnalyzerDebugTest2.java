package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import org.junit.jupiter.api.Test;

import java.util.List;

class AnalyzerDebugTest2 {
    
    @Test
    void debugAnalyze2() throws Exception {
        String input = "12/10 + (3+4)/5";
        Lexer lexer = new Lexer(input, Lexer.Mode.L_EXT);
        Parser parser = new Parser(lexer.tokenize());
        AstNode node = parser.parse();
        
        System.out.println("Root AST: " + node.getClass().getSimpleName());
        
        List<FractionFormAnalyzer.FractionAnalysisResult> results = FractionFormAnalyzer.analyze(node);
        
        System.out.println("Results count: " + results.size());
        for (int i = 0; i < results.size(); i++) {
            FractionFormAnalyzer.FractionAnalysisResult r = results.get(i);
            System.out.println("  Result " + i + ": " + r.getClass().getSimpleName());
            if (r instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult cr) {
                System.out.println("    Status: " + cr.analysis().getStatus());
                System.out.println("    Value: " + cr.analysis().getValue());
            }
        }
    }
}
