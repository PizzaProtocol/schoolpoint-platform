package ru.ildar.schoolpoint.math.fraction.recommendation;

import ru.ildar.schoolpoint.math.fraction.SimpleFractionAnalysis;
import ru.ildar.schoolpoint.math.fraction.CompoundFractionAnalysis;
import ru.ildar.schoolpoint.math.fraction.FractionFormAnalyzer;
import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;

/**
 * Политика генерации рекомендаций — расширяемая точка для педагогической уместности.
 * 
 * <p>Дефолтная реализация рекомендует всегда (кроме правил K4 и integer value).
 * Можно переопределить для добавления порогов (например, не рекомендовать сокращение
 * для очень больших чисел), учёта уровня ученика и т.д.
 */
public interface RecommendationPolicy {
    
    /**
     * Определяет, должна ли генерироваться рекомендация для simple дроби.
     * 
     * @param analysis результат анализа simple дроби
     * @param sourceNode исходный AST узел
     * @return тип рекомендации или null, если рекомендация не уместна
     */
    RecommendationType evaluateSimple(SimpleFractionAnalysis analysis, AstNode sourceNode);
    
    /**
     * Определяет, должна ли генерироваться рекомендация для compound дроби.
     * 
     * @param analysis результат анализа compound дроби
     * @param sourceNode исходный AST узел
     * @return тип рекомендации или null, если рекомендация не уместна
     *         (включая технические статусы — они не педагогические)
     */
    RecommendationType evaluateCompound(CompoundFractionAnalysis analysis, AstNode sourceNode);
    
    /**
     * Дефолтная политика: рекомендует по правилам спецификации Этапа 4.
     * - Simple: EXTRACT_WHOLE_PART, REDUCE_FRACTION, BOTH, или null
     * - Compound (EVALUATED): те же правила, что Simple (но isReducible всегда null)
     * - Compound (NOT_EVALUABLE, BUDGET_EXHAUSTED, TECHNICAL_FAILURE): null (не педагогические)
     * - NotAnalyzed: null
     */
    RecommendationPolicy DEFAULT = new RecommendationPolicy() {
        
        @Override
        public RecommendationType evaluateSimple(SimpleFractionAnalysis analysis, AstNode sourceNode) {
            // K4: isZero — нет рекомендации о сокращении
            if (analysis.isZero()) {
                return null;
            }
            
            boolean improper = analysis.isImproper();
            boolean reducible = analysis.isReducible();
            boolean integerValue = analysis.isIntegerValue();
            
            // isIntegerValue (2/1, 10/5) — нет рекомендации о целой части
            // Но если reducible — рекомендация REDUCE_FRACTION всё равно есть
            
            if (improper && !integerValue && reducible) {
                return RecommendationType.BOTH;
            }
            if (improper && !integerValue) {
                return RecommendationType.EXTRACT_WHOLE_PART;
            }
            if (reducible) {
                return RecommendationType.REDUCE_FRACTION;
            }
            
            // isProper && !isReducible — нет рекомендации
            return null;
        }
        
        @Override
        public RecommendationType evaluateCompound(CompoundFractionAnalysis analysis, AstNode sourceNode) {
            var status = analysis.getStatus();
            
            // Технические статусы — не педагогические рекомендации
            if (status != ru.ildar.schoolpoint.math.fraction.CompoundEvaluationStatus.EVALUATED) {
                return null;
            }
            
            // EVALUATED — применяем те же правила, что для Simple
            // Но isReducible всегда null для compound, поэтому только EXTRACT_WHOLE_PART
            Boolean isImproper = analysis.getIsImproper();
            Boolean isIntegerValue = analysis.getIsIntegerValue();
            
            if (Boolean.TRUE.equals(isImproper) && !Boolean.TRUE.equals(isIntegerValue)) {
                return RecommendationType.EXTRACT_WHOLE_PART;
            }
            
            return null;
        }
    };
}
