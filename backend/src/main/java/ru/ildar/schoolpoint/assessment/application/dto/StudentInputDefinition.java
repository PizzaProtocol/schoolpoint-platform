package ru.ildar.schoolpoint.assessment.application.dto;

import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Санитизированное определение поля ввода для student-представления.
 *
 * <p>Содержит {@code id}, {@code inputType} и {@code evaluationMode} — правильные ответы
 * ({@code correctAnswers}) и {@code caseSensitive} не передаются студенту.
 *
 * @param id            идентификатор поля (связь с элементом {@code content})
 * @param inputType     тип поля: TEXT, NUMBER, DECIMAL
 * @param evaluationMode режим проверки (frontend нужен для визуализации предпросмотра)
 */
public record StudentInputDefinition(
        String id,
        InputType inputType,
        EvaluationMode evaluationMode
) {
}
