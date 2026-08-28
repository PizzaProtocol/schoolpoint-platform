package ru.ildar.schoolpoint.assessment.application.dto.input;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Конфигурация интерактивного поля INPUT-вопроса.
 *
 * @param id             идентификатор поля (связывает элемент {@code content} с настройками)
 * @param inputType      тип поля: TEXT, NUMBER, DECIMAL
 * @param correctAnswers допустимые правильные ответы (не попадают в student-представление)
 * @param caseSensitive  учёт регистра; применим только для {@link InputType#TEXT}, дефолт false
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InputDefinition(
        String id,
        InputType inputType,
        List<String> correctAnswers,
        boolean caseSensitive
) {
}
