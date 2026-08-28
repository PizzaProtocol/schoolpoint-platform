package ru.ildar.schoolpoint.assessment.application.dto.input;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Структурированный контент INPUT-вопроса.
 *
 * <pre>{@code
 * {
 *   "content": [
 *     {"type": "TEXT", "value": "10 + "},
 *     {"type": "INPUT", "id": "input_1"},
 *     {"type": "TEXT", "value": " = 12"}
 *   ],
 *   "inputs": [
 *     {"id": "input_1", "inputType": "NUMBER", "correctAnswers": ["2"]}
 *   ]
 * }
 * }</pre>
 *
 * @param content элементы отображения (TEXT / INPUT)
 * @param inputs   конфигурация интерактивных полей, включая правильные ответы
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record InputQuestionContent(
        List<InputContentElement> content,
        List<InputDefinition> inputs
) {
}
