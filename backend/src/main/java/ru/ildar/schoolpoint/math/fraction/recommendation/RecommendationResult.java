package ru.ildar.schoolpoint.math.fraction.recommendation;

import java.util.List;

/**
 * Результат работы RecommendationEngine.
 * 
 * <p>Содержит список уникальных (после дедупликации) рекомендаций.
 * Не влияет на математическую оценку.
 */
public record RecommendationResult(
    List<Recommendation> recommendations,
    boolean hasRecommendations
) {
    public RecommendationResult {
        if (recommendations == null) throw new IllegalArgumentException("recommendations must not be null");
        // hasRecommendations вычисляется автоматически, но допускаем явное задание для тестов
        // В обычном использовании используйте RecommendationResult.of(recommendations)
    }
    
    /**
     * Создаёт результат с автоматическим вычислением hasRecommendations.
     */
    public static RecommendationResult of(List<Recommendation> recommendations) {
        return new RecommendationResult(
            List.copyOf(recommendations),
            recommendations != null && !recommendations.isEmpty()
        );
    }
    
    /**
     * Пустой результат (нет рекомендаций).
     */
    public static RecommendationResult empty() {
        return new RecommendationResult(List.of(), false);
    }
}
