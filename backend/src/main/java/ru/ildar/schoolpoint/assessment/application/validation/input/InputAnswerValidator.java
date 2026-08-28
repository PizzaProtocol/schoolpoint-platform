package ru.ildar.schoolpoint.assessment.application.validation.input;

import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Проверяет ответ ученика для конкретного {@link InputType}.
 *
 * <p>Некорректный ввод (не число для NUMBER и т.п.) считается неверным ответом,
 * а не ошибкой системы.
 */
public interface InputAnswerValidator {

    InputType supportedType();

    boolean isCorrect(InputDefinition definition, String studentAnswer);
}
