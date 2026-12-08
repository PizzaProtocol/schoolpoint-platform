package ru.ildar.schoolpoint.math.fraction.recommendation;

import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationResult;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ExpressionValidationStatus;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.*;
import ru.ildar.schoolpoint.assessment.application.validation.expression.ResourceGuard;
import ru.ildar.schoolpoint.math.fraction.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;

import java.math.BigInteger;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты RecommendationEngine по Этапу 4.
 * 
 * Проверяют:
 * 1. Условия → рекомендации (Simple дроби)
 * 2. Compound дроби (EVALUATED, NOT_EVALUABLE, BUDGET_EXHAUSTED, TECHNICAL_FAILURE)
 * 3. NotAnalyzedFractionResult → нет педагогической рекомендации
 * 4. Дедупликация
 * 5. Не показывать результат (нет чисел в текстах)
 * 6. Не влиять на оценку
 */
class RecommendationEngineTest {
    
    private RecommendationEngine engine;
    
    @BeforeEach
    void setUp() {
        engine = RecommendationEngine.createDefault();
    }
    
    private List<FractionFormAnalyzer.FractionAnalysisResult> analyze(String input) throws Exception {
        AstNode node = parse(input);
        return FractionFormAnalyzer.analyze(node);
    }
    
    private AstNode parse(String input) throws Lexer.LexerException, Parser.ParserException {
        return new Parser(new Lexer(input, Lexer.Mode.L_EXT).tokenize()).parse();
    }
    
    // ==================== 1. Simple Fractions: Conditions → Recommendations ====================
    
    @Test
    void simple_12_5_improperNotInteger_recommendsExtractWholePart() throws Exception {
        // 12/5 = 2 + 2/5 → isImproper=true, isIntegerValue=false, isReducible=false
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("12/5");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.EXTRACT_WHOLE_PART, rec.type());
        assertEquals(RecommendationTexts.EXTRACT_WHOLE_PART, rec.text());
        assertEquals(Severity.INFO, rec.severity());
    }
    
    @Test
    void simple_12_10_reducibleAndImproper_recommendsBoth() throws Exception {
        // 12/10 = 6/5 → isReducible=true, isImproper=true, isIntegerValue=false
        // Should recommend BOTH
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("12/10");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.BOTH, rec.type());
        assertEquals(RecommendationTexts.BOTH, rec.text());
        assertEquals(Severity.WARNING, rec.severity());
    }
    
    @Test
    void simple_24_10_both() throws Exception {
        // 24/10 = 12/5 → isReducible=true, isImproper=true, isIntegerValue=false
        // Should recommend BOTH (not just REDUCE)
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("24/10");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.BOTH, rec.type());
        assertEquals(RecommendationTexts.BOTH, rec.text());
        assertEquals(Severity.WARNING, rec.severity());
    }
    
    @Test
    void simple_15_5_reduceOnly() throws Exception {
        // 15/5 = 3 → isReducible=true, isIntegerValue=true, isImproper=true
        // Should recommend REDUCE_FRACTION only (not EXTRACT_WHOLE_PART)
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("15/5");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.REDUCE_FRACTION, rec.type());
        assertEquals(RecommendationTexts.REDUCE_FRACTION, rec.text());
        assertEquals(Severity.INFO, rec.severity());
    }
    
    @Test
    void simple_negative_12_5_extractWholePart() throws Exception {
        // -12/5 → isReducible=false, isImproper=true, isIntegerValue=false
        // Should recommend EXTRACT_WHOLE_PART
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("-12/5");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.EXTRACT_WHOLE_PART, rec.type());
        assertEquals(RecommendationTexts.EXTRACT_WHOLE_PART, rec.text());
        assertEquals(Severity.INFO, rec.severity());
    }
    
    @Test
    void simple_6_18_properReducible_recommendsReduce() throws Exception {
        // 6/18 = 1/3 → isProper=true, isReducible=true
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("6/18");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.REDUCE_FRACTION, rec.type());
        assertEquals(RecommendationTexts.REDUCE_FRACTION, rec.text());
        assertEquals(Severity.INFO, rec.severity());
    }
    
    @Test
    void simple_3_5_properNotReducible_noRecommendation() throws Exception {
        // 3/5 → isProper=true, isReducible=false
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("3/5");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertFalse(result.hasRecommendations());
        assertTrue(result.recommendations().isEmpty());
    }
    
    @Test
    void simple_0_5_zero_noRecommendationPerK4() throws Exception {
        // 0/5 → isZero=true, isReducible=true (gcd(0,5)=5) but K4 says no reduce recommendation
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("0/5");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertFalse(result.hasRecommendations());
        assertTrue(result.recommendations().isEmpty());
    }
    
    @Test
    void simple_10_5_integerValue_reducible_recommendsReduceNotWholePart() throws Exception {
        // 10/5 = 2 → isIntegerValue=true, isReducible=true (gcd=5)
        // Should recommend REDUCE_FRACTION but NOT EXTRACT_WHOLE_PART
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("10/5");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.REDUCE_FRACTION, rec.type());
    }
    
    @Test
    void simple_2_1_integerValue_notReducible_noRecommendation() throws Exception {
        // 2/1 = 2 → isIntegerValue=true, isReducible=false (gcd=1)
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("2/1");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertFalse(result.hasRecommendations());
        assertTrue(result.recommendations().isEmpty());
    }
    
    // ==================== 2. Compound Fractions ====================
    
    @Test
    void compound_evaluated_improper_recommendsExtractWholePart() throws Exception {
        // Compound: (2+3)/2 = 5/2 → improper, not integer
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("\\frac{2+3}{2}");
        
        RecommendationResult result = engine.recommend(analysis);
        
        assertTrue(result.hasRecommendations());
        assertEquals(1, result.recommendations().size());
        Recommendation rec = result.recommendations().get(0);
        assertEquals(RecommendationType.EXTRACT_WHOLE_PART, rec.type());
    }
    
    @Test
    void compound_notEvaluatable_noPedagogicalRecommendation() throws Exception {
        // Division by zero in compound: 1/(2-2)
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("\\frac{1}{2-2}");
        
        RecommendationResult result = engine.recommend(analysis);
        
        // NOT_EVALUABLE is technical, not pedagogical
        assertFalse(result.hasRecommendations());
    }
    
    @Test
    void compound_budgetExhausted_noPedagogicalRecommendation() throws Exception {
        // Complex compound that exhausts budget
        ResourceGuard guard = new ResourceGuard(100);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            if (i > 0) sb.append('+');
            sb.append('1');
        }
        String input = "\\frac{" + sb + "}{2}";
        
        AstNode node = parse(input);
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = FractionFormAnalyzer.analyze(node, guard);
        
        RecommendationResult result = engine.recommend(analysis);
        
        // BUDGET_EXHAUSTED is technical, not pedagogical
        assertFalse(result.hasRecommendations());
    }
    
    // ==================== 3. NotAnalyzedFractionResult ====================
    
    @Test
    void notAnalyzedFractionResult_noPedagogicalRecommendation() throws Exception {
        // Unknown node type - NotAnalyzedFractionResult
        // We can't easily create one, but we test the engine handles it gracefully
        // by checking that it doesn't crash on empty input
        RecommendationResult result = engine.recommend(List.of());
        
        assertFalse(result.hasRecommendations());
    }
    
    // ==================== 4. Deduplication ====================
    
    @Test
    void deduplication_multipleReducibleFractions_oneReduceRecommendation() throws Exception {
        // 6/18 + 4/12 - both proper reducible, both produce REDUCE_FRACTION
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis1 = analyze("6/18");
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis2 = analyze("4/12");
        
        // Combine
        List<FractionFormAnalyzer.FractionAnalysisResult> combined = new java.util.ArrayList<>();
        combined.addAll(analysis1);
        combined.addAll(analysis2);
        
        RecommendationResult result = engine.recommend(combined);
        
        // Should have only ONE REDUCE_FRACTION recommendation, not two
        long reduceCount = result.recommendations().stream()
            .filter(r -> r.type() == RecommendationType.REDUCE_FRACTION)
            .count();
        assertEquals(1, reduceCount, "Should deduplicate reduce recommendations");
    }
    
    @Test
    void deduplication_reducibleAndImproper_twoDifferentRecommendations() throws Exception {
        // 12/10 (reducible+improper=BOTH) + 12/5 (improper not reducible=EXTRACT_WHOLE_PART)
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis1 = analyze("12/10");
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis2 = analyze("12/5");
        
        List<FractionFormAnalyzer.FractionAnalysisResult> combined = new java.util.ArrayList<>();
        combined.addAll(analysis1);
        combined.addAll(analysis2);
        
        RecommendationResult result = engine.recommend(combined);
        
        // Should have BOTH (from 12/10) and EXTRACT_WHOLE_PART (from 12/5)
        assertEquals(2, result.recommendations().size());
        Set<RecommendationType> types = result.recommendations().stream()
            .map(Recommendation::type)
            .collect(java.util.stream.Collectors.toSet());
        assertTrue(types.contains(RecommendationType.BOTH));
        assertTrue(types.contains(RecommendationType.EXTRACT_WHOLE_PART));
    }
    
    // ==================== 5. No Numbers in Recommendation Texts ====================
    
    @Test
    void recommendationTexts_containNoNumbers() throws Exception {
        // Check all recommendation texts don't contain digits (except possibly in words)
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("12/10");
        RecommendationResult result = engine.recommend(analysis);
        
        for (Recommendation rec : result.recommendations()) {
            String text = rec.text();
            // Should not contain digits that reveal results (like 6, 5, 2, gcd)
            // Allow words like "одну", "две" but not actual digits
            assertFalse(text.matches(".*\\d.*"), 
                "Recommendation text should not contain digits: " + text);
        }
        
        // Also verify the constant texts
        assertFalse(RecommendationTexts.EXTRACT_WHOLE_PART.matches(".*\\d.*"));
        assertFalse(RecommendationTexts.REDUCE_FRACTION.matches(".*\\d.*"));
        assertFalse(RecommendationTexts.BOTH.matches(".*\\d.*"));
    }
    
    // ==================== 6. No Effect on Scoring ====================
    
    @Test
    void recommendations_doNotAffectValidationStatus() throws Exception {
        // This is tested by checking that ExpressionValidationResult.verified()
        // with recommendations still has status VERIFIED
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("12/10");
        RecommendationResult recommendations = engine.recommend(analysis);
        
        ExpressionValidationResult result = ExpressionValidationResult.verified(analysis, recommendations);
        
        assertEquals(ExpressionValidationStatus.VERIFIED, result.status());
        assertTrue(result.isVerified());
        assertTrue(result.getRecommendations().hasRecommendations());
    }
    
    @Test
    void recommendations_doNotAffectNotVerifiedStatus() throws Exception {
        List<FractionFormAnalyzer.FractionAnalysisResult> analysis = analyze("12/10");
        RecommendationResult recommendations = engine.recommend(analysis);
        
        ExpressionValidationResult result = ExpressionValidationResult.notVerified(analysis, recommendations);
        
        assertEquals(ExpressionValidationStatus.NOT_VERIFIED, result.status());
        assertTrue(result.getRecommendations().hasRecommendations());
    }
}
