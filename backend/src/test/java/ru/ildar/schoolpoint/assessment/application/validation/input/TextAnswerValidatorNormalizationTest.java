package ru.ildar.schoolpoint.assessment.application.validation.input;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.domain.InputType;

class TextAnswerValidatorNormalizationTest {

    private TextAnswerValidator validator;

    @BeforeEach
    void setUp() {
        validator = new TextAnswerValidator();
    }

    // ── Backward compatibility (all new fields null) ─────────────────────

    @Test
    void nullSettings_matchesOriginalBehavior_trimAndCaseInsensitive() {
        // All new fields null → trim + case-insensitive (original behavior)
        InputDefinition d = def(null, null, null, false, "Париж");
        assertTrue(validator.isCorrect(d, "  Париж  "));
        assertTrue(validator.isCorrect(d, "париж"));
        assertTrue(validator.isCorrect(d, "ПАРИЖ"));
    }

    @Test
    void nullSettings_caseSensitive_exactAfterTrim() {
        InputDefinition d = def(null, null, null, true, "Париж");
        assertTrue(validator.isCorrect(d, "Париж"));
        assertFalse(validator.isCorrect(d, "париж"));
        assertTrue(validator.isCorrect(d, "  Париж  "));
    }

    // ── trimWhitespace ───────────────────────────────────────────────────

    @Test
    void trimWhitespace_true_trimsLeadingAndTrailing() {
        InputDefinition d = def(true, null, null, false, "Москва");
        assertTrue(validator.isCorrect(d, "  Москва  "));
        assertTrue(validator.isCorrect(d, "Москва"));
    }

    @Test
    void trimWhitespace_false_preservesLeadingAndTrailing() {
        InputDefinition d = def(false, null, null, false, " Москва ");
        // Student answer has leading/trailing space, expected has leading/trailing space
        assertTrue(validator.isCorrect(d, " Москва "));
        // Student answer without spaces should NOT match (spaces are significant)
        assertFalse(validator.isCorrect(d, "Москва"));
    }

    @Test
    void trimWhitespace_null_treatedAsTrue() {
        InputDefinition d = def(null, null, null, false, "Москва");
        assertTrue(validator.isCorrect(d, "  Москва  "));
    }

    // ── normalizeWhitespace ──────────────────────────────────────────────

    @Test
    void normalizeWhitespace_true_collapsesInternalSpaces() {
        InputDefinition d = def(null, true, null, false, "Москва город");
        assertTrue(validator.isCorrect(d, "Москва   город"));
        assertTrue(validator.isCorrect(d, "Москва\tгород"));
        assertTrue(validator.isCorrect(d, "Москва город"));
    }

    @Test
    void normalizeWhitespace_true_doesNotImplicitlyTrim() {
        // normalizeWhitespace=true should NOT trim; trimming is controlled by trimWhitespace
        InputDefinition d = def(false, true, null, false, " Москва ");
        // Leading/trailing spaces preserved (trimWhitespace=false), internal collapsed
        assertTrue(validator.isCorrect(d, "  Москва  "));
        // Without leading/trailing spaces, should NOT match (spaces significant)
        assertFalse(validator.isCorrect(d, "Москва"));
    }

    @Test
    void normalizeWhitespace_true_withTrim() {
        // Both trimWhitespace=true and normalizeWhitespace=true
        InputDefinition d = def(true, true, null, false, "Москва город");
        assertTrue(validator.isCorrect(d, "  Москва   город  "));
        assertTrue(validator.isCorrect(d, "Москва город"));
    }

    @Test
    void normalizeWhitespace_null_noNormalization() {
        InputDefinition d = def(null, null, null, false, "Москва  город");
        // Multiple spaces are NOT collapsed (normalizeWhitespace is null/false)
        assertFalse(validator.isCorrect(d, "Москва город"));
    }

    // ── normalizeYo ──────────────────────────────────────────────────────

    @Test
    void normalizeYo_true_normalizesYoToYe() {
        InputDefinition d = def(null, null, true, false, "елка");
        assertTrue(validator.isCorrect(d, "ёлка"));
        assertTrue(validator.isCorrect(d, "Ёлка"));
        assertTrue(validator.isCorrect(d, "ЕЛКА"));
    }

    @Test
    void normalizeYo_true_bidirectionalYoYe() {
        InputDefinition d = def(null, null, true, false, "ёж");
        assertTrue(validator.isCorrect(d, "еж"));
        assertTrue(validator.isCorrect(d, "Еж"));
    }

    @Test
    void normalizeYo_null_noNormalization() {
        InputDefinition d = def(null, null, null, false, "елка");
        assertFalse(validator.isCorrect(d, "ёлка"));
    }

    // ── Combined settings ────────────────────────────────────────────────

    @Test
    void combined_allSettingsEnabled() {
        InputDefinition d = def(true, true, true, false, "Москва  столица");
        // Normalize: trim + collapse spaces + ё/е
        assertTrue(validator.isCorrect(d, "  Москва   столица  "));
        assertTrue(validator.isCorrect(d, "Москва столица"));
    }

    @Test
    void combined_trimFalse_normalizeTrue_yoTrue() {
        InputDefinition d = def(false, true, true, false, " ёлка ");
        // trimWhitespace=false: preserve leading/trailing spaces
        // normalizeWhitespace=true: collapse internal
        // normalizeYo=true: ё→е
        assertTrue(validator.isCorrect(d, "  ёлка  "));
        assertTrue(validator.isCorrect(d, " елка "));
        assertFalse(validator.isCorrect(d, "ёлка")); // no leading/trailing space
    }

    @Test
    void combined_caseSensitiveWithNormalization() {
        InputDefinition d = def(true, true, true, true, "Москва  столица");
        assertTrue(validator.isCorrect(d, " Москва   столица "));
        assertFalse(validator.isCorrect(d, "москва столица")); // case-sensitive
    }

    // ── Multiple correct answers ─────────────────────────────────────────

    @Test
    void multipleAnswers_normalizationAppliedToAll() {
        InputDefinition d = new InputDefinition("input_1", InputType.TEXT,
                List.of("Москва", "Moscow"), false, true, true, false, null);
        assertTrue(validator.isCorrect(d, "Москва"));
        assertTrue(validator.isCorrect(d, " Moscow "));
        assertTrue(validator.isCorrect(d, "  Москва  "));
    }

    // ── Edge cases ───────────────────────────────────────────────────────

    @Test
    void emptyString_afterTrim_isIncorrect() {
        InputDefinition d = def(true, null, null, false, "Москва");
        assertFalse(validator.isCorrect(d, ""));
        assertFalse(validator.isCorrect(d, "   "));
    }

    @Test
    void nullAnswer_isAlwaysIncorrect() {
        InputDefinition d = def(true, true, true, false, "test");
        assertFalse(validator.isCorrect(d, null));
    }

    // ── Helpers ──────────────────────────────────────────────────────────

    private InputDefinition def(Boolean trimWhitespace, Boolean normalizeWhitespace,
                                Boolean normalizeYo, boolean caseSensitive, String correctAnswer) {
        return new InputDefinition("input_1", InputType.TEXT, List.of(correctAnswer),
                caseSensitive, trimWhitespace, normalizeWhitespace, normalizeYo, null);
    }
}
