package ru.ildar.schoolpoint.assessment.application.validation.input;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Проверка NUMBER-поля.
 *
 * <p>Нормализация: trim + канонизация через {@link BigDecimal} — {@code 2}, {@code 02},
 * {@code 2.0}, {@code 2.00} эквивалентны. Некорректный ввод ({@code abc}) → неверно.
 */
@Component
public class NumberAnswerValidator implements InputAnswerValidator {

    @Override
    public InputType supportedType() {
        return InputType.NUMBER;
    }

    @Override
    public boolean isCorrect(InputDefinition definition, String studentAnswer) {
        if (definition == null || definition.correctAnswers() == null || studentAnswer == null) {
            return false;
        }
        BigDecimal normalizedStudent = parse(studentAnswer);
        if (normalizedStudent == null) {
            return false;
        }
        for (String correctAnswer : definition.correctAnswers()) {
            BigDecimal normalizedCorrect = parse(correctAnswer);
            if (normalizedCorrect != null && normalizedCorrect.compareTo(normalizedStudent) == 0) {
                return true;
            }
        }
        return false;
    }

    private BigDecimal parse(String value) {
        try {
            return new BigDecimal(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
