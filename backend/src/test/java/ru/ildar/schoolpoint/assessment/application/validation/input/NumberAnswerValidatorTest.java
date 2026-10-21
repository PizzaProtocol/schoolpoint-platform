package ru.ildar.schoolpoint.assessment.application.validation.input;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

class NumberAnswerValidatorTest {

    private NumberAnswerValidator validator;
    private InputDefinition definition;

    @BeforeEach
    void setUp() {
        validator = new NumberAnswerValidator();
        definition = new InputDefinition("input_1", InputType.NUMBER, List.of("2"), false);
    }

    @Test
    void exactMatch_isCorrect() {
        assertTrue(validator.isCorrect(definition, "2"));
    }

    @Test
    void leadingZeros_isCorrect() {
        assertTrue(validator.isCorrect(definition, "02"));
        assertTrue(validator.isCorrect(definition, "002"));
    }

    @Test
    void decimalPoint_isCorrect() {
        assertTrue(validator.isCorrect(definition, "2.0"));
        assertTrue(validator.isCorrect(definition, "2.00"));
    }

    /**
     * `BigDecimal` accepts a leading OR a trailing decimal point:
     * {@code new BigDecimal("2.")} = 2 and {@code new BigDecimal(".2")} = 0.2
     * (measured on OpenJDK 21). Such answers are therefore CORRECT, and the
     * local lesson preview mirror (frontend
     * {@code features/question-player/lib/answerCheck.ts}) must accept them too.
     *
     * <p>Pinned here because a wrong reading of the {@code BigDecimal}
     * grammar (claiming it rejects these forms) would silently break the
     * mirror/server parity.
     */
    @Test
    void leadingOrTrailingDot_isCorrect() {
        // "2." parses as 2 -> equal to the reference "2".
        assertTrue(validator.isCorrect(definition, "2."));
        // ".2" parses as 0.2 -> equal to the reference "0.2" (not to "2").
        InputDefinition tenth = new InputDefinition("input_1", InputType.NUMBER, List.of("0.2"), false);
        assertTrue(validator.isCorrect(tenth, ".2"));
        assertFalse(validator.isCorrect(definition, ".2"));
    }

    @Test
    void signAndExponent_areCorrect() {
        assertTrue(validator.isCorrect(definition, "+2"));
        assertTrue(validator.isCorrect(definition, "2e0"));
        assertTrue(validator.isCorrect(definition, "20E-1"));
    }

    @Test
    void exponentWithoutDigits_isIncorrect() {
        assertFalse(validator.isCorrect(definition, "2e"));
    }

    @Test
    void whitespace_isIgnored() {
        assertTrue(validator.isCorrect(definition, " 2 "));
    }

    @Test
    void wrongNumber_isIncorrect() {
        assertFalse(validator.isCorrect(definition, "3"));
    }

    @Test
    void emptyAnswer_isIncorrect() {
        assertFalse(validator.isCorrect(definition, ""));
        assertFalse(validator.isCorrect(definition, "   "));
    }

    @Test
    void nonNumeric_isIncorrect() {
        assertFalse(validator.isCorrect(definition, "abc"));
        assertFalse(validator.isCorrect(definition, "2a"));
    }

    @Test
    void nullAnswer_isIncorrect() {
        assertFalse(validator.isCorrect(definition, null));
    }

    @Test
    void multipleCorrectAnswers() {
        InputDefinition multi = new InputDefinition("input_1", InputType.NUMBER, List.of("2", "two"), false);
        assertTrue(validator.isCorrect(multi, "2"));
        assertFalse(validator.isCorrect(multi, "two"));
    }

    @Test
    void supportsNumberType() {
        assertTrue(validator.supportedType() == InputType.NUMBER);
    }
}