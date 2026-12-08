package ru.ildar.schoolpoint.math.fraction.recommendation;

import ru.ildar.schoolpoint.assessment.application.validation.expression.math.AstNode;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Дедупликация рекомендаций.
 * 
 * <p>Ключ: (recommendationType, set of sourceNode identities).
 * Одна рекомендация на тип в рамках одного ответа.
 * Не дублируем «сократить» для нескольких дробей — одна рекомендация.
 */
public final class RecommendationDeduplicator {
    
    private RecommendationDeduplicator() {}
    
    /**
     * Дедуплицирует список рекомендаций.
     * 
     * <p>Объединяет рекомендации одного типа, накапливая sourceNodes.
     * Текст и severity берутся от первой рекомендации данного типа.
     * 
     * @param recommendations входной список (может содержать дубликаты по типу)
     * @return список уникальных рекомендаций
     */
    public static List<Recommendation> deduplicate(List<Recommendation> recommendations) {
        if (recommendations == null || recommendations.isEmpty()) {
            return List.of();
        }
        
        // Группируем по типу
        Map<RecommendationType, List<Recommendation>> byType = recommendations.stream()
            .collect(Collectors.groupingBy(Recommendation::type));
        
        return byType.entrySet().stream()
            .map(entry -> {
                RecommendationType type = entry.getKey();
                List<Recommendation> sameType = entry.getValue();
                
                // Объединяем все sourceNodes
                Set<AstNode> allSources = sameType.stream()
                    .flatMap(r -> r.sourceNodes().stream())
                    .collect(Collectors.toCollection(LinkedHashSet::new));
                
                // Берём текст и severity от первой
                Recommendation first = sameType.get(0);
                
                // Для BOTH severity = WARNING, для остальных INFO
                Severity severity = (type == RecommendationType.BOTH) ? Severity.WARNING : first.severity();
                
                return new Recommendation(type, first.text(), allSources, severity);
            })
            .collect(Collectors.toCollection(LinkedHashList::new));
    }
    
    // LinkedHashSet сохраняет порядок вставки
    // LinkedHashList не существует в JDK, используем ArrayList с сохранением порядка
    private static class LinkedHashList<T> extends ArrayList<T> {
        public LinkedHashList() { super(); }
        public LinkedHashList(Collection<? extends T> c) { super(c); }
    }
}
