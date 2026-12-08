package ru.ildar.schoolpoint.math.fraction.recommendation;

import ru.ildar.schoolpoint.math.fraction.FractionFormAnalyzer;
import ru.ildar.schoolpoint.math.fraction.SimpleFractionAnalysis;
import ru.ildar.schoolpoint.math.fraction.CompoundFractionAnalysis;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import java.util.*;
import java.util.logging.Logger;

/**
 * Педагогический движок рекомендаций по формам дробей.
 * 
 * <p>Работает ТОЛЬКО с результатами side-channel от {@link FractionFormAnalyzer}.
 * Не читает AST, не вызывает Analyzer повторно.
 * Не влияет на математическую оценку.
 * 
 * <p>Правила (Спецификация Этапа 4):
 * <ul>
 *   <li>Simple: EXTRACT_WHOLE_PART, REDUCE_FRACTION, BOTH, или none</li>
 *   <li>Compound EVALUATED: только EXTRACT_WHOLE_PART (isReducible всегда null)</li>
 *   <li>Compound NOT_EVALUABLE/BUDGET_EXHAUSTED/TECHNICAL_FAILURE: не педагогические</li>
 *   <li>NotAnalyzedFractionResult: не педагогические</li>
 * </ul>
 */
public final class RecommendationEngine {
    
    private static final Logger LOG = Logger.getLogger(RecommendationEngine.class.getName());
    
    private final RecommendationPolicy policy;
    
    public RecommendationEngine(RecommendationPolicy policy) {
        this.policy = policy != null ? policy : RecommendationPolicy.DEFAULT;
    }
    
    /**
     * Создаёт движок с дефолтной политикой.
     */
    public static RecommendationEngine createDefault() {
        return new RecommendationEngine(RecommendationPolicy.DEFAULT);
    }
    
    /**
     * Генерирует рекомендации на основе результатов анализа форм дробей.
     * 
     * @param fractionFormAnalysis результаты от FractionFormAnalyzer (side-channel)
     * @return RecommendationResult с уникальными рекомендациями
     */
    public RecommendationResult recommend(List<FractionFormAnalyzer.FractionAnalysisResult> fractionFormAnalysis) {
        if (fractionFormAnalysis == null || fractionFormAnalysis.isEmpty()) {
            return RecommendationResult.empty();
        }
        
        List<Recommendation> rawRecommendations = new ArrayList<>();
        
        for (FractionFormAnalyzer.FractionAnalysisResult result : fractionFormAnalysis) {
            RecommendationType type = null;
            AstNode sourceNode = null;
            
            if (result instanceof FractionFormAnalyzer.SimpleFractionAnalysisResult simple) {
                type = policy.evaluateSimple(simple.analysis(), simple.sourceNode());
                sourceNode = simple.sourceNode();
                
            } else if (result instanceof FractionFormAnalyzer.CompoundFractionAnalysisResult compound) {
                type = policy.evaluateCompound(compound.analysis(), compound.sourceNode());
                sourceNode = compound.sourceNode();
                
            } else if (result instanceof FractionFormAnalyzer.NotAnalyzedFractionResult notAnalyzed) {
                // Не педагогическая рекомендация — только лог
                LOG.fine("NotAnalyzedFractionResult (not pedagogical): " + notAnalyzed.reason());
                continue;
            }
            
            if (type != null && sourceNode != null) {
                String text = textForType(type);
                Severity severity = (type == RecommendationType.BOTH) ? Severity.WARNING : Severity.INFO;
                Set<AstNode> sources = Set.of(sourceNode);
                rawRecommendations.add(new Recommendation(type, text, sources, severity));
            }
        }
        
        // Дедупликация
        List<Recommendation> deduplicated = RecommendationDeduplicator.deduplicate(rawRecommendations);
        
        // Логирование для диагностики
        for (Recommendation rec : deduplicated) {
            LOG.fine("Recommendation: type=" + rec.type() + ", sources=" + rec.sourceNodes().size() + ", text=" + rec.text());
        }
        
        return RecommendationResult.of(deduplicated);
    }
    
    /**
     * Возвращает текст рекомендации по типу.
     * Тексты — константы из RecommendationTexts.
     */
    private String textForType(RecommendationType type) {
        return switch (type) {
            case EXTRACT_WHOLE_PART -> RecommendationTexts.EXTRACT_WHOLE_PART;
            case REDUCE_FRACTION -> RecommendationTexts.REDUCE_FRACTION;
            case BOTH -> RecommendationTexts.BOTH;
        };
    }
}
