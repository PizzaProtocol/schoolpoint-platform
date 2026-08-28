package ru.ildar.schoolpoint.assessment.application.validation.input;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

class DecimalAnswerValidatorTest {

    private DecimalAnswerValidator validator;
    private InputDefinition definition;

    @BeforeEach
    void setUp() {
        validator = new DecimalAnswerValidator();
        definition = new InputDefinition("input_1", InputType.DECIMAL, List.of("2.5"), false);
    }

    @Test
    void dotFormat_isCorrect() {
        assertTrue(validator.isCorrect(definition, "2.5"));
    }

    @Test
    void commaFormat_isEquivalent() {
        assertTrue(validator.isCorrect(definition, "2,5"));
    }

    @Test
    void integerFormats_areAccepted() {
        InputDefinition integer = new InputDefinition("input_1", InputType.DECIMAL, List.of("10"), false);
        assertTrue(validator.isCorrect(integer, "10"));
        assertTrue(validator.isCorrect(integer, "10.0"));
        assertTrue(validator.isCorrect(integer, "10,0"));
    }

    @Test
    void wrongValue_isIncorrect() {
        assertFalse(validator.isCorrect(definition, "3.5"));
        assertFalse(validator.isCorrect(definition, "3,5"));
    }

    @Test
    void mixedSeparators_areIncorrect() {
        assertFalse(validator.isCorrect(definition, "1,234,567"));
        assertFalse(validator.isCorrect(definition, "1.234.567"));
        assertFalse(validator.isCorrect(definition, "2,5.5"));
    }

    @Test
    void nonNumeric_isIncorrect() {
        assertFalse(validator.isCorrect(definition, "abc"));
        assertFalse(validator.isCorrect(definition, "2.5abc"));
        assertFalse(validator.isCorrect(definition, ""));
        assertFalse(validator.isCorrect(definition, null));
    }

    @Test
    void negativeDecimals_areSupported() {
        InputDefinition negative = new InputDefinition("input_1", InputType.DECIMAL, List.of("-2.5"), false);
        assertTrue(validator.isCorrect(negative, "-2,5"));
        assertFalse(validator.isCorrect(negative, "2.5"));
    }

    @Test
    void supportsDecimalType() {
        assertTrue(validator.supportedType() == InputType.DECIMAL);
    }
}