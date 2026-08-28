package ru.ildar.schoolpoint.assessment.application.validation.input;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

class TextAnswerValidatorTest {

    private TextAnswerValidator validator;

    @BeforeEach
    void setUp() {
        validator = new TextAnswerValidator();
    }

    @Test
    void exactMatch_isCorrect() {
        InputDefinition d = definition(false, "Париж");
        assertTrue(validator.isCorrect(d, "Париж"));
    }

    @Test
    void caseInsensitive_byDefault() {
        InputDefinition d = definition(false, "Париж");
        assertTrue(validator.isCorrect(d, "париж"));
        assertTrue(validator.isCorrect(d, "ПАРИЖ"));
        assertTrue(validator.isCorrect(d, "паРиЖ"));
    }

    @Test
    void caseSensitive_whenEnabled() {
        InputDefinition d = definition(true, "Париж");
        assertTrue(validator.isCorrect(d, "Париж"));
        assertFalse(validator.isCorrect(d, "париж"));
        assertFalse(validator.isCorrect(d, "ПАРИЖ"));
    }

    @Test
    void whitespace_isIgnored() {
        InputDefinition d = definition(false, "Париж");
        assertTrue(validator.isCorrect(d, "  Париж  "));
    }

    @Test
    void wrongValue_isIncorrect() {
        InputDefinition d = definition(false, "Париж");
        assertFalse(validator.isCorrect(d, "Лондон"));
    }

    @Test
    void multipleCorrectAnswers() {
        InputDefinition d = new InputDefinition("input_1", InputType.TEXT,
                List.of("Париж", "Paris"), false);
        assertTrue(validator.isCorrect(d, "париж"));
        assertTrue(validator.isCorrect(d, "PARIS"));
        assertFalse(validator.isCorrect(d, "Лондон"));
    }

    @Test
    void emptyAndNull_areIncorrect() {
        InputDefinition d = definition(false, "Париж");
        assertFalse(validator.isCorrect(d, ""));
        assertFalse(validator.isCorrect(d, null));
    }

    private InputDefinition definition(boolean caseSensitive, String correctAnswer) {
        return new InputDefinition("input_1", InputType.TEXT, List.of(correctAnswer), caseSensitive);
    }
}