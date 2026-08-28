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