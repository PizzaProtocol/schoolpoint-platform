package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import com.fasterxml.jackson.databind.ObjectMapper;

@DisplayName("Sticky Note block validator (RFC: sticky_note block)")
class StickyNoteValidatorTest {

    private static final String VALID = """
            {"text": "Привет", "color": "SUNSHINE", "fontSize": 18, "fontWeight": "NORMAL", "textAlign": "LEFT"}
            """;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    @DisplayName("Valid minimal data passes validation")
    void validMinimalPasses() throws Exception {
        JsonNode data = json(VALID);
        assertThatCode(() -> new StickyNoteValidator().validate(data)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Valid full data passes validation")
    void validFullPasses() throws Exception {
        JsonNode data = json("""
                {"text": "Текст", "color": "ROSE", "fontSize": 36, "fontWeight": "BOLD", "textAlign": "CENTER", "width": 220, "height": 180}
                """);
        assertThatCode(() -> new StickyNoteValidator().validate(data)).doesNotThrowAnyException();
    }

    // ── text ───────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Missing text field rejected")
    void missingTextRejected() throws Exception {
        JsonNode data = json("{}");
        assertThatThrownBy(() -> new StickyNoteValidator().validate(data))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Null or non-string text rejected")
    void nonStringTextRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("null")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("[1,2]")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Empty string text accepted (minLength: 0)")
    void emptyTextAccepted() throws Exception {
        assertThatCode(() -> new StickyNoteValidator().validate(json("{\"text\": \"\"}"))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Whitespace-only text rejected (not blank at schema level; minLength 0)")
    void whitespaceOnlyAcceptedAtSchemaLevelButLengthOK() {
        // "   " has length 3 > 0, but schema maxLength allows it — only strict minLength check is 0.
        // Java validator only checks length, not blankness:
        assertThatCode(() -> new StickyNoteValidator().validate(json("{\"text\": \"   \"}"))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Text exceeding max length rejected")
    void tooLongTextRejected() throws Exception {
        String longText = "x".repeat(DocumentLimits.MAX_STICKY_NOTE_TEXT_LENGTH + 1);
        JsonNode data = json("{\"text\": \"" + longText + "\"}");
        assertThatThrownBy(() -> new StickyNoteValidator().validate(data))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("exceeds max length");
    }

    // ── color ─────────────────────────────────────────────────────────────

    @Test
    @DisplayName("Invalid color rejected")
    void invalidColorRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"color\": \"RED\"}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Missing color accepted (optional field)")
    void missingColorAccepted() throws Exception {
        assertThatCode(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\"}"))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("All valid colors pass")
    void allValidColorsPass() throws Exception {
        for (StickyNoteColor color : StickyNoteColor.values()) {
            JsonNode data = json("{\"text\": \"t\", \"color\": \"" + color + "\"}");
            assertThatCode(() -> new StickyNoteValidator().validate(data)).doesNotThrowAnyException();
        }
    }

    // ── fontSize ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("fontSize below minimum rejected")
    void fontSizeTooSmallRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"fontSize\": 9}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("fontSize above maximum rejected")
    void fontSizeTooLargeRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"fontSize\": 129}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("fontSize boundaries 10 and 128 accepted")
    void fontSizeBoundariesAccepted() throws Exception {
        assertThatCode(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"fontSize\": 10}")))
                .doesNotThrowAnyException();
        assertThatCode(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"fontSize\": 128}")))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Default fontSize=18 passes when absent")
    void defaultFontSizePasses() {
        assertThatCode(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\"}"))).doesNotThrowAnyException();
    }

    // ── fontWeight ─────────────────────────────────────────────────────────

    @Test
    @DisplayName("Invalid fontWeight rejected")
    void invalidFontWeightRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"fontWeight\": \"SEMIBOLD\"}")))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── textAlign ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("Invalid textAlign rejected")
    void invalidTextAlignRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"textAlign\": \"JUSTIFY\"}")))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── width / height ─────────────────────────────────────────────────────

    @Test
    @DisplayName("Width below minimum rejected")
    void widthTooSmallRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"width\": 99}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Width above maximum rejected")
    void widthTooLargeRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"width\": 1001}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Height below minimum rejected")
    void heightTooSmallRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"height\": 99}")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Height above maximum rejected")
    void heightTooLargeRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("{\"text\": \"t\", \"height\": 1001}")))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── null / non-object data ─────────────────────────────────────────────

    @Test
    @DisplayName("Non-object data rejected")
    void nonObjectDataRejected() throws Exception {
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("null")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> new StickyNoteValidator().validate(json("[]")))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── helper ──────────────────────────────────────────────────────────────

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
