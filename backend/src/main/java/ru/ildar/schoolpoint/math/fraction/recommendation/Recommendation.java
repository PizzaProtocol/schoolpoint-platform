package ru.ildar.schoolpoint.math.fraction.recommendation;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import java.util.Set;

/**
 * Одна педагогическая рекомендация.
 * 
 * <p>Не содержит конкретных чисел преобразования (gcd, сокращённая дробь, целая часть).
 * Текст — константа из {@link RecommendationTexts}.
 */
public record Recommendation(
    RecommendationType type,
    String text,
    Set<AstNode> sourceNodes,
    Severity severity
) {
    public Recommendation {
        if (type == null) throw new IllegalArgumentException("type must not be null");
        if (text == null || text.isBlank()) throw new IllegalArgumentException("text must not be blank");
        if (sourceNodes == null) throw new IllegalArgumentException("sourceNodes must not be null");
        if (severity == null) throw new IllegalArgumentException("severity must not be null");
    }
    
    /**
     * Создаёт рекомендацию с уровнем INFO по умолчанию.
     */
    public static Recommendation info(RecommendationType type, String text, Set<AstNode> sourceNodes) {
        return new Recommendation(type, text, sourceNodes, Severity.INFO);
    }
    
    /**
     * Создаёт рекомендацию с уровнем WARNING.
     */
    public static Recommendation warning(RecommendationType type, String text, Set<AstNode> sourceNodes) {
        return new Recommendation(type, text, sourceNodes, Severity.WARNING);
    }
}
