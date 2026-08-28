package ru.ildar.schoolpoint.assessment.application.validation.input;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Проверка TEXT-поля.
 *
 * <p>Нормализация: trim; при {@code caseSensitive=false} (дефолт) сравнение без учёта регистра
 * (Париж / париж / ПАРИЖ эквивалентны), при {@code true} — точное сравнение.
 */
@Component
public class TextAnswerValidator implements InputAnswerValidator {

    @Override
    public InputType supportedType() {
        return InputType.TEXT;
    }

    @Override
    public boolean isCorrect(InputDefinition definition, String studentAnswer) {
        if (definition == null || definition.correctAnswers() == null || studentAnswer == null) {
            return false;
        }
        String normalizedStudent = studentAnswer.trim();
        for (String correctAnswer : definition.correctAnswers()) {
            if (definition.caseSensitive()) {
                if (correctAnswer.equals(normalizedStudent)) {
                    return true;
                }
            } else if (correctAnswer.equalsIgnoreCase(normalizedStudent)) {
                return true;
            }
        }
        return false;
    }
}
