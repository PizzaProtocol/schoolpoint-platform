package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("SchoolPoint Document AST: MeaningfulContentPolicy (fail-closed)")
class MeaningfulContentPolicyTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String BLOCK_ID = "a1b2c3d4-1111-2222-3333-444455556666";
    private static final String STROKE_ID = "b2c3d4e5-1111-2222-3333-444455556666";

    // ── Structural input ──────────────────────────────────────────────────

    @Test
    @DisplayName("Malformed block: null/non-object никогда не содержателен")
    void malformedBlockNotMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(null)).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("null"))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("[1, 2]"))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("\"text\""))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("42"))).isFalse();
    }

    // ── Type handling ─────────────────────────────────────────────────────

    @Test
    @DisplayName("Некорректный type не содержателен")
    void invalidTypeNotMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "version": 1, "data": {"children": [{"type": "text", "text": "x"}]}}
                """.formatted(BLOCK_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "type": null, "version": 1, "data": {}}
                """.formatted(BLOCK_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "type": 123, "version": 1, "data": {}}
                """.formatted(BLOCK_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "type": true, "version": 1, "data": {}}
                """.formatted(BLOCK_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "type": {"x": 1}, "version": 1, "data": {}}
                """.formatted(BLOCK_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "type": [1], "version": 1, "data": {}}
                """.formatted(BLOCK_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "%s", "type": "WIZARD", "version": 1, "data": {}}
                """.formatted(BLOCK_ID)))).isFalse();
    }

    // ── DRAWING ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("DRAWING: штрих с >= 2 точками содержателен, иначе нет")
    void drawingMeaningfulness() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": []}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3, "points": []}]}
                """.formatted(STROKE_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}]}]}
                """.formatted(STROKE_ID)))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}
                """.formatted(STROKE_ID)))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [
                  {"id": "%s", "color": "#000000", "width": 3, "points": [{"x": 0, "y": 0}]},
                  {"id": "%s", "color": "#000000", "width": 3,
                   "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}
                ]}
                """.formatted(STROKE_ID, STROKE_ID)))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [
                  {"id": "%s", "color": "#000000", "width": 3, "points": [{"x": 0, "y": 0}]},
                  {"id": "%s", "color": "#000000", "width": 3, "points": [{"x": 1, "y": 2}]}
                ]}
                """.formatted(STROKE_ID, STROKE_ID)))).isFalse();
    }

    @Test
    @DisplayName("DRAWING: malformed data/strokes безопасны при прямом вызове (fail-closed, без исключений)")
    void malformedDrawingNotMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", "null"))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", "[]"))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", "{}"))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": null}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": {}}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": "text"}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [null]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": ["text"]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [123]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [true]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [[]]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [{}]}
                """))).isFalse();
    }

    @Test
    @DisplayName("DRAWING: валидный meaningful stroke + malformed stroke → true (structural validation выполняется до policy)")
    void validStrokeWithMalformedStrokeMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DRAWING", """
                {"strokes": [
                  null,
                  {"id": "%s", "color": "#000000", "width": 3,
                   "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}
                ]}
                """.formatted(STROKE_ID)))).isTrue();
    }

    // ── Existing types ────────────────────────────────────────────────────

    @Test
    @DisplayName("TEXT/HEADING/QUOTE/CALLOUT: пустой текст не содержателен, текст есть — содержателен")
    void textFamilyMeaningfulness() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block("TEXT", """
                {"children": [{"type": "text", "text": "   "}]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("TEXT", """
                {"children": [{"type": "text", "text": "Привет"}]}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("HEADING", """
                {"children": [{"type": "text", "text": "Заголовок"}]}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("QUOTE", """
                {"children": [{"type": "text", "text": "Цитата"}]}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("CALLOUT", """
                {"children": [{"type": "text", "text": "Заметка"}]}
                """))).isTrue();
    }

    @Test
    @DisplayName("MATH/YOUTUBE/IMAGE/FILE/DIVIDER: существующая семантика сохранена")
    void otherTypesMeaningfulness() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block("MATH", """
                {"latex": "   "}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("MATH", """
                {"latex": "x^2"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "videoId": "dQw4w9WgXcQ"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("IMAGE", """
                {}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("IMAGE", """
                {"assetId": "asset-1"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("FILE", """
                {"assetId": "asset-2"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("PDF", """
                {"assetId": "asset-3"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("EPUB", """
                {"assetId": "asset-4"}
                """))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("EPUB", """
                {}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("DIVIDER", """
                {}
                """))).isFalse();
    }

    // ── Disabled / unhandled types (fail-closed) ──────────────────────────

    @Test
    @DisplayName("Disabled-типы EXCALIDRAW/CALCULATOR не содержательны (meaningful=true в registry, case нет)")
    void disabledTypesNotMeaningful() {
        // Проверка того, что default -> false устранил проблему: оба типа
        // зарегистрированы с meaningful=true, но не имеют semantic case.
        assertThat(BlockRegistry.definition(BlockType.EXCALIDRAW).meaningful()).isTrue();
        assertThat(BlockRegistry.definition(BlockType.CALCULATOR).meaningful()).isTrue();

        assertThat(MeaningfulContentPolicy.isMeaningful(block("EXCALIDRAW", """
                {"elements": [{"x": 1, "y": 2}]}
                """))).isFalse();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("CALCULATOR", """
                {"expression": "1+1"}
                """))).isFalse();
    }

    // ── helpers ───────────────────────────────────────────────────────────

    private static JsonNode block(String type, String rawData) {
        return json("""
                {"id": "%s", "type": "%s", "version": 1, "data": %s}
                """.formatted(BLOCK_ID, type, rawData));
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
