package ru.ildar.schoolpoint.assessment.application.validation.input;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

/**
 * Проверка TEXT-поля.
 *
 * <p>Нормализация применяется одинаково к ответу студента и каждому эталонному ответу
 * через единый метод {@link #normalize(String, InputDefinition)}:
 * <ul>
 *   <li>{@code trimWhitespace == null || true} → trim leading/trailing whitespace</li>
 *   <li>{@code trimWhitespace == false} → preserve leading/trailing whitespace</li>
 *   <li>{@code normalizeWhitespace == true} → collapse consecutive whitespace to single space</li>
 *   <li>{@code normalizeWhitespace} НЕ неявно выполняет trim; trim управляется только trimWhitespace</li>
 *   <li>{@code normalizeYo == true} → normalize ё/Ё to е/Е</li>
 *   <li>{@code caseSensitive} управляет финальным сравнением регистра</li>
 * </ul>
 *
 * <p>При null-значениях новыx полей поведение идентично исходному (trim + case-insensitive).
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
        String normalizedStudent = normalize(studentAnswer, definition);
        for (String correctAnswer : definition.correctAnswers()) {
            String normalizedExpected = normalize(correctAnswer, definition);
            if (definition.caseSensitive()) {
                if (normalizedExpected.equals(normalizedStudent)) {
                    return true;
                }
            } else if (normalizedExpected.equalsIgnoreCase(normalizedStudent)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Apply normalization pipeline to a value. The same pipeline is applied to both
     * student answer and every expected answer.
     *
     * <p>Pipeline order: trim → normalizeWhitespace → normalizeYo.
     * Each step is controlled independently by the corresponding InputDefinition field.
     */
    static String normalize(String value, InputDefinition definition) {
        String result = value;

        // Step 1: trim (null treated as true — backward compatible)
        if (!Boolean.FALSE.equals(definition.trimWhitespace())) {
            result = result.trim();
        }

        // Step 2: collapse consecutive whitespace (null treated as false — no change)
        if (Boolean.TRUE.equals(definition.normalizeWhitespace())) {
            result = result.replaceAll("\\s+", " ");
        }

        // Step 3: ё/е normalization (null treated as false — no change)
        if (Boolean.TRUE.equals(definition.normalizeYo())) {
            result = result.replace('ё', 'е').replace('Ё', 'Е');
        }

        return result;
    }
}
