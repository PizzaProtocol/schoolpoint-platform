package ru.ildar.schoolpoint.assessment.application.dto.input;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Конфигурация интерактивного поля INPUT-вопроса.
 *
 * @param id                  идентификатор поля (связывает элемент {@code content} с настройками)
 * @param inputType           тип поля: TEXT, NUMBER, DECIMAL
 * @param correctAnswers      допустимые правильные ответы (не попадают в student-представление);
 *                            для {@link EvaluationMode#NO_EVALUATION} может быть пустым/null
 * @param caseSensitive       учёт регистра; применим только для {@link InputType#TEXT}, дефолт false
 * @param trimWhitespace      TEXT: удалять ведущие/замыкающие пробелы; null/true → trim, false → preserve
 * @param normalizeWhitespace TEXT: сворачивать последовательные пробелы в один; null/false → off, true → on
 * @param normalizeYo         TEXT: нормализовать ё/Ё → е/Е; null/false → off, true → on
 * @param evaluationMode      режим проверки; null → {@link EvaluationMode#IMMEDIATE} (обратная совместимость)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InputDefinition(
        String id,
        InputType inputType,
        List<String> correctAnswers,
        boolean caseSensitive,
        Boolean trimWhitespace,
        Boolean normalizeWhitespace,
        Boolean normalizeYo,
        EvaluationMode evaluationMode
) {
    /**
     * Backward-compatible constructor for existing callers (tests, Jackson deserialization fallback).
     */
    public InputDefinition(String id, InputType inputType, List<String> correctAnswers, boolean caseSensitive) {
        this(id, inputType, correctAnswers, caseSensitive, null, null, null, null);
    }

    /**
     * Возвращает Effective evaluation mode: null treated as IMMEDIATE for backward compatibility.
     */
    public EvaluationMode effectiveEvaluationMode() {
        return evaluationMode != null ? evaluationMode : EvaluationMode.IMMEDIATE;
    }
}
