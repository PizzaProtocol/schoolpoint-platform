package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Валидатор данных конкретного блока (уровень выше JSON Schema).
 * <p>
 * JSON Schema проверяет структуру (required/types/enum/length/unknown
 * properties), Java-валидатор — безопасность и бизнес-правила:
 * URL policy, YouTube parse, лимиты, содержательность.
 */
public interface BlockValidator {

    void validate(JsonNode data);
}