package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationEngine;
import ru.ildar.schoolpoint.math.fraction.recommendation.RecommendationPolicy;

/**
 * Spring-конфигурация для математической валидации выражений.
 *
 * <p>Регистрирует {@link RecommendationEngine} как бин контекста, чтобы
 * {@link ExpressionValidatorImpl} мог быть создан Spring'ом через
 * 4-аргументный конструктор (с рекомендациями). Без этого бина Spring не
 * может разрешить зависимость {@code RecommendationEngine} и не создаёт
 * {@code expressionValidatorImpl}, что ломает загрузку контекста в
 * {@code ExpressionQuestionAnswerServiceRecommendationTest}.
 *
 * <p>{@link RecommendationEngine} использует {@link RecommendationPolicy.DEFAULT}
 * без каких-либо обёрток — контракт рекомендаций Этапа 4 не обходит.
 */
@Configuration
public class ExpressionValidatorConfig {

    @Bean
    public RecommendationEngine recommendationEngine() {
        return new RecommendationEngine(RecommendationPolicy.DEFAULT);
    }
}
