package ru.ildar.schoolpoint.assessment.application.validation.input;

import java.math.BigDecimal;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Проверка DECIMAL-поля.
 *
 * <p>Допустим только один десятичный разделитель: {@code 2.5}, {@code 2,5}, {@code 10},
 * {@code 10.25}, {@code 10,25}. Смешанные форматы ({@code 1,234,567}) запрещены.
 * {@code 2,5} эквивалентно {@code 2.5}; сравнение через {@link BigDecimal#compareTo}.
 */
@Component
public class DecimalAnswerValidator implements InputAnswerValidator {

    private static final Pattern DECIMAL_PATTERN = Pattern.compile("^-?\\d+([.,]\\d+)?$");

    @Override
    public InputType supportedType() {
        return InputType.DECIMAL;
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
        String trimmed = value.trim();
        if (!DECIMAL_PATTERN.matcher(trimmed).matches()) {
            return null;
        }
        try {
            return new BigDecimal(trimmed.replace(',', '.'));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
