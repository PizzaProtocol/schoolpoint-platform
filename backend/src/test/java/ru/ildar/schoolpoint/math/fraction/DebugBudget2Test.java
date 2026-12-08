package ru.ildar.schoolpoint.math.fraction;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import org.junit.jupiter.api.Test;

class DebugBudget2Test {
    
    @Test
    void debugBudgetPropagation() throws Exception {
        ResourceGuard extractGuard = new ResourceGuard(10000);
        ResourceGuard evalGuard = new ResourceGuard(50);
        
        String input1 = "\\frac{1+1+1+1+1+1+1+1+1+1}{2}";
        String input2 = "\\frac{2+2+2+2+2+2+2+2+2+2}{3}";
        
        AstNode node1 = new Parser(new Lexer(input1, Lexer.Mode.L_EXT).tokenize()).parse();
        AstNode node2 = new Parser(new Lexer(input2, Lexer.Mode.L_EXT).tokenize()).parse();
        
        ExtractionResult ef1 = FractionRawValueExtractor.tryExtract(node1, extractGuard);
        System.out.println("ef1 success: " + ef1.isSuccess());
        
        // First evaluation
        try {
            Rational v1 = Evaluator.evaluate(ef1.getExtracted().orElseThrow().divisionNode(), evalGuard);
            System.out.println("First eval: " + v1 + ", remaining: " + evalGuard.getRemainingBudget());
        } catch (EvaluationException e) {
            System.out.println("First eval exception: " + e.getErrorCode() + ", remaining: " + evalGuard.getRemainingBudget());
        }
        
        // Second evaluation with SAME guard
        ExtractionResult ef2 = FractionRawValueExtractor.tryExtract(node2, extractGuard);
        System.out.println("ef2 success: " + ef2.isSuccess());
        
        try {
            Rational v2 = Evaluator.evaluate(ef2.getExtracted().orElseThrow().divisionNode(), evalGuard);
            System.out.println("Second eval: " + v2 + ", remaining: " + evalGuard.getRemainingBudget());
        } catch (EvaluationException e) {
            System.out.println("Second eval exception: " + e.getErrorCode() + ", remaining: " + evalGuard.getRemainingBudget());
        }
    }
    
    @Test
    void debugFastFail() throws Exception {
        // FractionFormAnalyzer создаёт СВОЙ guard внутри analyze()
        // Fast-fail проверяет guard.getRemainingBudget() == 0 внутри processFraction
        // Но этот guard создаётся НОВЫЙ каждый раз при вызове analyze()
        
        ResourceGuard exhaustedGuard = new ResourceGuard(10);
        // Исчерпаем его
        try {
            Evaluator.evaluate(
                new Parser(new Lexer("\\frac{1+2+3+4+5+6+7+8+9+10}{1}", Lexer.Mode.L_EXT).tokenize()).parse(),
                exhaustedGuard);
        } catch (EvaluationException ignored) {}
        
        System.out.println("Exhausted guard remaining: " + exhaustedGuard.getRemainingBudget());
        
        // Теперь вызываем analyze - он создаст СВОЙ новый guard!
        // Fast-fail не сработает, потому что это НОВЫЙ guard с полным бюджетом
        AstNode node2 = new Parser(new Lexer("\\frac{2+3}{5}", Lexer.Mode.L_EXT).tokenize()).parse();
        
        // Мы не можем передать guard в analyze() - он создаёт свой
        // Поэтому fast-fail в текущей реализации работает ТОЛЬКО внутри одного вызова analyze()
        // для несколько дробей в ОДНОМ выражении
        
        // Проверим: в ОДНОМ выражении с двумя compound дробями
        String input = "\\frac{1+1+1+1+1+1+1+1+1+1}{2} + \\frac{2+2+2+2+2+2+2+2+2+2}{3}";
        AstNode node = new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
        
        var results = FractionFormAnalyzer.analyze(node);
        System.out.println("Results in single analyze: " + results.size());
        for (int i = 0; i < results.size(); i++) {
            var r = results.get(i);
            if (r instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult cr) {
                System.out.println("  Result " + i + ": " + cr.analysis().getStatus());
            }
        }
    }
}
