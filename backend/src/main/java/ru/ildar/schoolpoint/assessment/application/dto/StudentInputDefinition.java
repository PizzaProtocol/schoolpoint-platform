package ru.ildar.schoolpoint.assessment.application.dto;

import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Санитизированное определение поля ввода для student-представления.
 *
 * <p>Содержит только {@code id} и {@code inputType} — правильные ответы
 * ({@code correctAnswers}) и {@code caseSensitive} не передаются студенту.
 *
 * @param id        идентификатор поля (связь с элементом {@code content})
 * @param inputType тип поля: TEXT, NUMBER, DECIMAL
 */
public record StudentInputDefinition(
        String id,
        InputType inputType
) {
}
