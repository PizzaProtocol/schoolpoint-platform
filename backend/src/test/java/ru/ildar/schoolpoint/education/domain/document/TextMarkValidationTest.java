package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentValidationService;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Контракт marks на inline text node: legacy string-марки (bold/italic/underline/
 * strikethrough/inlineCode) + object-марки textColor (#RRGGBB verbatim) и
 * fontSize (8..96). Проверяются оба уровня: JSON Schema и Java-валидатор.
 */
@DisplayName("Text marks: string marks + object marks textColor/fontSize")
class TextMarkValidationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String UUID1 = "a1b2c3d4-1111-2222-3333-444455556666";

    // ── Positive ──────────────────────────────────────────────────

    @Test
    @DisplayName("Legacy string-марки продолжают проходить без изменения семантики")
    void legacyStringMarksStillValid() {
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": ["bold", "italic", "underline", "strikethrough", "inlineCode"]}]""")))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("textColor: #RRGGBB в верхнем и нижнем регистре принимается (case-insensitive)")
    void textColorAccepted() {
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "textColor", "color": "#FF5733"}]}]""")))
                .doesNotThrowAnyException();
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "textColor", "color": "#ff5733"}]}]""")))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("fontSize: граничные значения 8 и 96 принимаются")
    void fontSizeBoundariesAccepted() {
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": 8}]}]""")))
                .doesNotThrowAnyException();
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": 96}]}]""")))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Все 7 видов marks в одном node проходят (макс. 8)")
    void allMarksCombinedAccepted() {
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [
                  "bold", "italic", "underline", "strikethrough", "inlineCode",
                  {"type": "textColor", "color": "#123456"},
                  {"type": "fontSize", "value": 24}]}]""")))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("HEADING/QUOTE/CALLOUT принимают тот же контракт marks (идентичные схемы)")
    void headingQuoteCalloutAcceptSameMarks() {
        String children = """
                [{"type": "text", "text": "x", "marks": [
                  "bold", {"type": "textColor", "color": "#ABCDEF"}, {"type": "fontSize", "value": 20}]}]""";

        assertThatCode(() -> validate(docWithBlock("HEADING", """
                {"level": 2, "children": %s}""".formatted(children))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validate(docWithBlock("QUOTE", """
                {"children": %s}""".formatted(children))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validate(docWithBlock("CALLOUT", """
                {"children": %s}""".formatted(children))))
                .doesNotThrowAnyException();
    }

    // ── Negative: textColor ──────────────────────────────────────

    @Test
    @DisplayName("textColor: неканонические форматы отклоняются (named/rgb/rgba/hsl/var/shorthand/alpha)")
    void textColorRejectsNonCanonicalFormats() {
        for (String color : new String[]{
                "red", "rgb(255,0,0)", "rgba(0,0,0,0.5)", "hsl(0,100%,50%)",
                "var(--brand)", "#FFF", "#FF5733AA", "#FF573", "#FF57333", ""}) {
            assertThatThrownBy(() -> validate(docWithChildren("""
                    [{"type": "text", "text": "x", "marks": [{"type": "textColor", "color": "%s"}]}]"""
                    .formatted(color))))
                    .as("Цвет должен быть отклонён: %s", color)
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    @Test
    @DisplayName("textColor: отсутствующий/пустой color, отсутствующий type, лишние поля → reject")
    void textColorRejectsBadShape() {
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "textColor"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "textColor", "color": null}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"color": "#FF5733"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "textColor", "color": "#FF5733", "weight": 700}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "textColor", "color": 123456}]}]""")))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── Negative: fontSize ───────────────────────────────────────

    @Test
    @DisplayName("fontSize: вне диапазона 8..96 → reject")
    void fontSizeOutOfRangeRejected() {
        for (int value : new int[]{0, 7, 97, -5}) {
            assertThatThrownBy(() -> validate(docWithChildren("""
                    [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": %d}]}]"""
                    .formatted(value))))
                    .as("Размер шрифта должен быть отклонён: %d", value)
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    @Test
    @DisplayName("fontSize: decimal/string/px/null/лишние поля → reject")
    void fontSizeRejectsBadShape() {
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": 24.5}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": "24"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": "24px"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": null}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "fontSize", "value": 24, "unit": "px"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── Negative: unknown / duplicates / limits ──────────────────

    @Test
    @DisplayName("Неизвестные marks (string и object) отклоняются")
    void unknownMarksRejected() {
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": ["neon"]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "neon", "value": 24}]}]""")))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [{"type": "bold", "value": 24}]}]""")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Дубликаты textColor/fontSize в одном node → reject (даже с разными значениями)")
    void duplicateValueMarksRejected() {
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [
                  {"type": "textColor", "color": "#FF5733"}, {"type": "textColor", "color": "#123456"}]}]""")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Duplicate textColor");
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [
                  {"type": "fontSize", "value": 24}, {"type": "fontSize", "value": 32}]}]""")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Duplicate fontSize");
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": [
                  {"type": "textColor", "color": "#FF5733"}, {"type": "textColor", "color": "#FF5733"}]}]""")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Дубликаты legacy string-марков → reject (uniqueItems)")
    void duplicateLegacyMarkRejected() {
        assertThatThrownBy(() -> validate(docWithChildren("""
                [{"type": "text", "text": "x", "marks": ["bold", "bold"]}]""")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Больше 8 marks в одном node → reject (maxItems)")
    void moreThanEightMarksRejected() {
        String nineMarks = """
                ["bold", "italic", "underline", "strikethrough", "inlineCode",
                 {"type": "textColor", "color": "#111111"}, {"type": "fontSize", "value": 24},
                 {"type": "textColor", "color": "#222222"}, {"type": "fontSize", "value": 32}]""";
        assertThatThrownBy(() -> validate(docWithChildren(
                "[{\"type\": \"text\", \"text\": \"x\", \"marks\": " + nineMarks + "}]")))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Marks внутри link-нод и paragraph проходят с тем же контрактом")
    void marksInsideLinkAndParagraphAccepted() {
        assertThatCode(() -> validate(docWithChildren("""
                [{"type": "paragraph", "children": [
                   {"type": "link", "url": "https://example.com", "children": [
                     {"type": "text", "text": "link", "marks": [{"type": "textColor", "color": "#112233"}]}]}]}]""")))
                .doesNotThrowAnyException();
    }

    // ── helpers ──────────────────────────────────────────────────

    private static void validate(JsonNode document) {
        new LessonDocumentValidationService().validateContent(document);
    }

    private static JsonNode docWithChildren(String childrenJson) {
        return docWithBlock("TEXT", """
                {"children": %s}""".formatted(childrenJson));
    }

    private static JsonNode docWithBlock(String type, String dataJson) {
        return json("""
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "%s", "version": 1, "data": %s}]}"""
                .formatted(UUID1, type, dataJson));
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
