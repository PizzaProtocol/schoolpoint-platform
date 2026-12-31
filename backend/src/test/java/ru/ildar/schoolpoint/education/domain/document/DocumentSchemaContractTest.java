package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentValidationService;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Доказательство единого validation contract: lesson-document.json (generic)
 * + block-specific JSON Schema + Java-валидаторы на реальном production path
 * {@link LessonDocumentValidationService#validateContent} (используется и в
 * save, и в publish).
 */
@DisplayName("Document Schema contract: generic document schema + block-specific validation")
class DocumentSchemaContractTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String BLOCK_ID = "a1b2c3d4-1111-2222-3333-444455556666";
    private static final String STROKE_ID = "b2c3d4e5-1111-2222-3333-444455556666";

    private static final LessonDocumentValidationService VALIDATION =
            new LessonDocumentValidationService();

    // ── Schema dispatch: block-specific schema реально вызывается ─────────

    @Test
    @DisplayName("Dispatch: DRAWING data с unknown field отклоняется block-specific schema (generic data его пропускает)")
    void unknownFieldInDrawingDataProvesBlockSchemaDispatch() {
        assertThatThrownBy(() -> validateContent(document(block("DRAWING", """
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}], "foo": 1}
                """.formatted(STROKE_ID)))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Dispatch: block-specific schema напрямую отклоняет malformed DRAWING data")
    void blockSchemaDirectlyRejectsMalformedDrawing() {
        JsonNode data = json("""
                {"strokes": "wrong"}
                """);
        assertThatThrownBy(() -> DocumentSchemaValidator.validateBlockData(BlockType.DRAWING, data))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Dispatch: блок-специфичные схемы загружены для всех известных типов (кроме disabled)")
    void blockSchemasLoadedForEnabledTypes() {
        for (BlockType type : BlockType.values()) {
            if (!BlockRegistry.definition(type).isSupported()) {
                continue;
            }
            assertThatCode(() -> DocumentSchemaValidator.validateBlockData(type, emptyDataFor(type)))
                    .as("block-специфичная схема должна быть загружена для " + type)
                    .doesNotThrowAnyException();
        }
    }

    // ── DRAWING через полный production path ──────────────────────────────

    @Test
    @DisplayName("DRAWING strokes=wrong отклоняется полным pipeline")
    void drawingWrongStrokesRejected() {
        assertThatThrownBy(() -> validateContent(document(block("DRAWING", """
                {"strokes": "wrong"}
                """)))).isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("DRAWING strokes=[] структурно валиден, но не meaningful для publish")
    void emptyDrawingStructurallyValidButNotMeaningful() {
        JsonNode document = document(block("DRAWING", """
                {"strokes": []}
                """));
        assertThatCode(() -> validateContent(document)).doesNotThrowAnyException();
        assertThat(MeaningfulContentPolicy.isMeaningful(document.get("blocks").get(0))).isFalse();
    }

    @Test
    @DisplayName("Malformed DRAWING через полный path: все кейсы отклоняются")
    void malformedDrawingRejectedThroughFullPath() {
        String[] malformedData = {
                "{}",
                "[]",
                "null",
                "{\"strokes\": null}",
                "{\"strokes\": {}}",
                "{\"strokes\": \"text\"}",
                "{\"strokes\": [null]}",
                "{\"strokes\": [[]]}",
                "{\"strokes\": [{\"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": [{\"x\": 1, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"abc\", \"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": [{\"x\": 1, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"width\": 3,"
                        + "\"points\": [{\"x\": 1, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"red\", \"width\": 3,"
                        + "\"points\": [{\"x\": 1, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 0,"
                        + "\"points\": [{\"x\": 1, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 101,"
                        + "\"points\": [{\"x\": 1, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": []}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": [{\"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": [{\"x\": 1}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": [{\"x\": 100001, \"y\": 2}]}]}",
                "{\"strokes\": [{\"id\": \"" + STROKE_ID + "\", \"color\": \"#000000\", \"width\": 3,"
                        + "\"points\": [{\"x\": 1, \"y\": 100001}]}]}",
        };
        for (String data : malformedData) {
            assertThatThrownBy(() -> validateContent(document(block("DRAWING", data))))
                    .as("DRAWING data должен быть отклонён: " + data)
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    // ── additionalProperties:false на всех уровнях ────────────────────────

    @Test
    @DisplayName("additionalProperties:false работает на document, block, data, stroke, point")
    void additionalPropertiesFalseEnforcedOnAllLevels() {
        assertThatThrownBy(() -> validateContent(document(json("""
                {"id": "%s", "type": "DIVIDER", "version": 1, "data": {}, "extra": 1}
                """.formatted(BLOCK_ID))))).isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("DRAWING", """
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2}], "extra": 1}]}
                """.formatted(STROKE_ID))))).isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("DRAWING", """
                {"strokes": [{"id": "%s", "color": "#000000", "width": 3,
                  "points": [{"x": 1, "y": 2, "extra": 1}]}]}
                """.formatted(STROKE_ID))))).isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("TEXT", """
                {"children": [{"type": "text", "text": "x"}], "extra": 1}
                """)))).isInstanceOf(BlockValidationException.class);
    }

    // ── YOUTUBE runtime-state boundary ───────────────────────────────────
    @Test
    @DisplayName("YOUTUBE title: строка 1..255 в properties/required, пустой/длинный/null отклоняются")
    void youtubeTitleContract() {
        assertThatCode(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "%s",
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """.formatted("я".repeat(255)))))).doesNotThrowAnyException();

        assertThatThrownBy(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "",
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """)))).isInstanceOf(BlockValidationException.class);

        assertThatThrownBy(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "%s",
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """.formatted("я".repeat(256)))))).isInstanceOf(BlockValidationException.class);

        assertThatThrownBy(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": null,
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """)))).isInstanceOf(BlockValidationException.class);

        assertThatThrownBy(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ",
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """)))).isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("YOUTUBE schema не содержит isPlaying и отклоняет его через additionalProperties:false")
    void youtubeSchemaForbidsRuntimeIsPlaying() {
        assertThatCode(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                 "aspectRatio": "16:9", "width": 640, "height": 360}
                """)))).doesNotThrowAnyException();
        assertThatThrownBy(() -> DocumentSchemaValidator.validateBlockData(
                BlockType.YOUTUBE,
                json("""
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                 "aspectRatio": "16:9", "width": 640, "height": 360,
                 "isPlaying": false}
                """)))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("YOUTUBE", """
                {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                 "videoId": "dQw4w9WgXcQ", "title": "Видео",
                 "aspectRatio": "16:9", "width": 640, "height": 360,
                 "isPlaying": true}
                """)))).isInstanceOf(BlockValidationException.class);
    }

    // ── AUDIO pinned placement flag ───────────────────────────────────────

    @Test
    @DisplayName("AUDIO pinned: true/false валидны, не-boolean отклоняется, assetId всё ещё обязателен")
    void audioPinnedFlagContract() {
        assertThatCode(() -> validateContent(document(block("AUDIO",
                "{\"assetId\": \"%s\", \"pinned\": true}".formatted(BLOCK_ID)))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateContent(document(block("AUDIO",
                "{\"assetId\": \"%s\", \"pinned\": false}".formatted(BLOCK_ID)))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateContent(document(block("AUDIO",
                "{\"assetId\": \"%s\"}".formatted(BLOCK_ID)))))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> validateContent(document(block("AUDIO",
                "{\"assetId\": \"%s\", \"pinned\": \"yes\"}".formatted(BLOCK_ID)))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("AUDIO", "{\"pinned\": true}"))))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── TEXT hide settings ────────────────────────────────────────────────

    @Test
    @DisplayName("TEXT hideMode/hiddenByDefault: valid enum + boolean, invalid values rejected, absent stays valid")
    void textHideSettingsContract() {
        for (String mode : new String[]{"none", "blur", "collapse"}) {
            assertThatCode(() -> validateContent(document(block("TEXT",
                    "{\"children\": [{\"type\": \"text\", \"text\": \"x\"}], \"hideMode\": \"" + mode
                            + "\", \"hiddenByDefault\": true}"))))
                    .as("hideMode " + mode + " must be valid")
                    .doesNotThrowAnyException();
        }
        assertThatCode(() -> validateContent(document(block("TEXT",
                "{\"children\": [{\"type\": \"text\", \"text\": \"x\"}]}"))))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> validateContent(document(block("TEXT",
                "{\"children\": [{\"type\": \"text\", \"text\": \"x\"}], \"hideMode\": \"fade\"}"))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("TEXT",
                "{\"children\": [{\"type\": \"text\", \"text\": \"x\"}], \"hiddenByDefault\": \"yes\"}"))))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── TEXT inline-answer (Cloze) ────────────────────────────────────────

    @Test
    @DisplayName("inline-answer: валиден в TEXT/QUOTE/CALLOUT/HEADING (paragraph, list-item, root) + blanks round-trip")
    void inlineAnswerClozeContract() {
        assertThatCode(() -> validateContent(document(block("TEXT", """
                {"children": [
                  {"type": "paragraph", "children": [
                    {"type": "text", "text": "My name is "},
                    {"type": "inline-answer", "id": "blank_1", "answerType": "TEXT"},
                    {"type": "text", "text": "."}
                  ]},
                  {"type": "inline-answer", "id": "answer_2", "answerType": "NUMBER"},
                  {"type": "list", "ordered": false, "items": [
                    {"type": "list-item", "children": [
                      {"type": "paragraph", "children": [
                        {"type": "inline-answer", "id": "answer_3", "answerType": "DECIMAL"}
                      ]}
                    ]}
                  ]}
                ],
                "blanks": {
                  "blank_1": {"id": "blank_1", "answers": ["Anna"], "caseSensitive": false},
                  "answer_2": {"id": "answer_2", "answers": ["42"]}
                }}
                """))))
                .doesNotThrowAnyException();

        assertThatCode(() -> validateContent(document(
                block("QUOTE", """
                {"children": [{"type": "inline-answer", "id": "q_1", "answerType": "TEXT"}]}
                """),
                block("CALLOUT", """
                {"children": [{"type": "paragraph", "children": [
                  {"type": "inline-answer", "id": "c_1", "answerType": "TEXT"}
                ]}]}
                """),
                block("HEADING", """
                {"level": 2, "children": [{"type": "inline-answer", "id": "h_1", "answerType": "TEXT"}]}
                """))))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("inline-answer: неизвестный answerType, пустой/длинный id и лишние поля отклоняются")
    void inlineAnswerValidationRejectsMalformedNodes() {
        String[] malformed = {
                "{\"type\": \"inline-answer\", \"id\": \"a\", \"answerType\": \"BOOLEAN\"}",
                "{\"type\": \"inline-answer\", \"id\": \"\", \"answerType\": \"TEXT\"}",
                "{\"type\": \"inline-answer\", \"id\": \"" + "x".repeat(65) + "\", \"answerType\": \"TEXT\"}",
                "{\"type\": \"inline-answer\", \"id\": \"a\", \"answerType\": \"TEXT\", \"extra\": 1}",
        };
        for (String node : malformed) {
            assertThatThrownBy(() -> validateContent(document(block("TEXT",
                    "{\"children\": [{\"type\": \"paragraph\", \"children\": [" + node + "]}]}"))))
                    .as("malformed inline-answer must be rejected: " + node)
                    .isInstanceOf(BlockValidationException.class);
        }
        assertThatThrownBy(() -> validateContent(document(block("TEXT", """
                {"children": [{"type": "inline-answer", "id": "a", "answerType": "TEXT"}],
                 "blanks": {"a": {"id": "a", "answers": "not-array"}}}
                """)))).isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("inline-answer is meaningful content even without surrounding text")
    void inlineAnswerIsMeaningful() {
        assertThat(MeaningfulContentPolicy.isMeaningful(block("TEXT", """
                {"children": [{"type": "paragraph", "children": [
                  {"type": "inline-answer", "id": "blank_1", "answerType": "TEXT"}
                ]}]}
                """))).isTrue();
    }

    // ── EPUB ──────────────────────────────────────────────────────────────

    @Test
    @DisplayName("EPUB: минимальный блок валиден, PDF-поля отклоняются, прогресс в документе запрещён")
    void epubBlockContract() {
        assertThatCode(() -> validateContent(document(block("EPUB",
                "{\"assetId\": \"%s\"}".formatted(BLOCK_ID)))))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateContent(document(block("EPUB",
                "{\"assetId\": \"%s\", \"title\": \"Книга\", \"initialEpubLocation\": \"epubcfi(/6/2)\"}".formatted(BLOCK_ID)))))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> validateContent(document(block("EPUB", "{}"))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("EPUB", "{\"assetId\": \"not-a-uuid\"}"))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("EPUB",
                "{\"assetId\": \"%s\", \"fields\": []}".formatted(BLOCK_ID)))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("EPUB",
                "{\"assetId\": \"%s\", \"annotations\": []}".formatted(BLOCK_ID)))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(document(block("EPUB",
                "{\"assetId\": \"%s\", \"epubLocation\": \"epubcfi(/6/2)\"}".formatted(BLOCK_ID)))))
                .isInstanceOf(BlockValidationException.class);
        assertThat(MeaningfulContentPolicy.isMeaningful(block("EPUB",
                "{\"assetId\": \"%s\"}".formatted(BLOCK_ID)))).isTrue();
        assertThat(MeaningfulContentPolicy.isMeaningful(block("EPUB", "{}"))).isFalse();
    }

    @Test
    @DisplayName("STICKY_NOTE fontSize boundaries 10 and 128 pass the complete validation contract")
    void stickyNoteFontSizeBoundaries() {
        for (int fontSize : new int[]{10, 128}) {
            assertThatCode(() -> validateContent(document(block(
                    "STICKY_NOTE",
                    "{\"text\":\"x\",\"fontSize\":" + fontSize + "}"))))
                    .as("fontSize " + fontSize + " must be valid in schema and Java validator")
                    .doesNotThrowAnyException();
        }
        for (int fontSize : new int[]{9, 129}) {
            assertThatThrownBy(() -> validateContent(document(block(
                    "STICKY_NOTE",
                    "{\"text\":\"x\",\"fontSize\":" + fontSize + "}"))))
                    .as("fontSize " + fontSize + " must be rejected")
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    // ── Disabled / unknown types ──────────────────────────────────────────

    @Test
    @DisplayName("Disabled-типы известны JSON Schema, но отклоняются BlockRegistry")
    void disabledTypesKnownToSchemaRejectedByRegistry() {
        for (String type : new String[]{"EXCALIDRAW", "CALCULATOR"}) {
            JsonNode document = document(block(type, "{}"));
            assertThatCode(() -> DocumentSchemaValidator.validateDocument(document))
                    .as(type + ": schema-слой знает тип")
                    .doesNotThrowAnyException();
            assertThatThrownBy(() -> validateContent(document))
                    .as(type + ": полный path отклоняет (registry)")
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("not supported yet");
        }
    }

    @Test
    @DisplayName("Unknown block type отклоняется на JSON Schema enum layer")
    void unknownTypeRejectedAtSchemaLayer() {
        JsonNode document = document(block("UNKNOWN", "{}"));
        assertThatThrownBy(() -> DocumentSchemaValidator.validateDocument(document))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Invalid document");
        assertThatThrownBy(() -> validateContent(document))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── Version boundaries ────────────────────────────────────────────────

    @Test
    @DisplayName("schemaVersion/block.version: 1 валиден, 0 и 2 отклоняются")
    void versionBoundaries() {
        assertThatThrownBy(() -> validateContent(json("""
                {"schemaVersion": 0, "blocks": [%s]}
                """.formatted(block("TEXT", "{\"children\": [{\"type\": \"text\", \"text\": \"x\"}]}")))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(json("""
                {"schemaVersion": 2, "blocks": [%s]}
                """.formatted(block("TEXT", "{\"children\": [{\"type\": \"text\", \"text\": \"x\"}]}")))))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(json("""
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "TEXT", "version": 0,
                  "data": {"children": [{"type": "text", "text": "x"}]}}]}
                """.formatted(BLOCK_ID)))).isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateContent(json("""
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "TEXT", "version": 2,
                  "data": {"children": [{"type": "text", "text": "x"}]}}]}
                """.formatted(BLOCK_ID)))).isInstanceOf(BlockValidationException.class);
        assertThatCode(() -> validateContent(json("""
                {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "TEXT", "version": 1,
                  "data": {"children": [{"type": "text", "text": "x"}]}}]}
                """.formatted(BLOCK_ID)))).doesNotThrowAnyException();
    }

    // ── UUID contract ─────────────────────────────────────────────────────

    @Test
    @DisplayName("block.id: canonical UUID 8-4-4-4-12 обязателен (schema pattern)")
    void blockIdUuidPatternEnforced() {
        for (String badId : new String[]{
                "abc",
                "b2c3d4e5-1111-2222-3333-44445555666",
                "b2c3d4e5111122223333444455556666",
        }) {
            assertThatThrownBy(() -> validateContent(json("""
                    {"schemaVersion": 1, "blocks": [{"id": "%s", "type": "TEXT", "version": 1,
                      "data": {"children": [{"type": "text", "text": "x"}]}}]}
                    """.formatted(badId))))
                    .as("block id должен быть отклонён: " + badId)
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    // ── Max blocks boundary ───────────────────────────────────────────────

    @Test
    @DisplayName("128 блоков валидны, 129 отклоняются (schema maxItems = DocumentLimits.MAX_BLOCKS)")
    void maxBlocksBoundary() {
        assertThatCode(() -> validateContent(document(drawingBlocks(128))))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> validateContent(document(drawingBlocks(129))))
                .isInstanceOf(BlockValidationException.class);
        assertThat(DocumentLimits.MAX_BLOCKS).isEqualTo(128);
    }

    // ── Document size limit ───────────────────────────────────────────────

    @Test
    @DisplayName("MAX_DOCUMENT_BYTES (512 KB) проверяется Java-слоем на production path")
    void documentSizeBoundary() {
        JsonNode below = document(textBlocksWithPayload(30, "x".repeat(10_000)));
        assertThat(utf8Bytes(below)).isLessThan(DocumentLimits.MAX_DOCUMENT_BYTES);
        assertThatCode(() -> validateContent(below)).doesNotThrowAnyException();

        JsonNode above = document(textBlocksWithPayload(60, "x".repeat(10_000)));
        assertThat(utf8Bytes(above)).isGreaterThan(DocumentLimits.MAX_DOCUMENT_BYTES);
        assertThatThrownBy(() -> validateContent(above))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Document exceeds max size");
    }

    @Test
    @DisplayName("Размер: ровно 512 KB принят, 512 KB + 1 байт отклонён (reject iff bytes > MAX)")
    void documentSizeExactBoundary() {
        JsonNode exact = textDocAtExactUtf8Bytes(DocumentLimits.MAX_DOCUMENT_BYTES);
        assertThat(utf8Bytes(exact)).isEqualTo(DocumentLimits.MAX_DOCUMENT_BYTES);
        assertThatCode(() -> validateContent(exact)).doesNotThrowAnyException();

        JsonNode over = textDocAtExactUtf8Bytes(DocumentLimits.MAX_DOCUMENT_BYTES + 1);
        assertThat(utf8Bytes(over)).isEqualTo(DocumentLimits.MAX_DOCUMENT_BYTES + 1);
        assertThatThrownBy(() -> validateContent(over))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Document exceeds max size");
    }

    @Test
    @DisplayName("Размер меряется UTF-8 байтами сериализованного JSON, а не длиной Java String")
    void documentSizeMeasuredInUtf8BytesNotJavaChars() {
        int maxChars = largestCharsWithUtf8SizeAtMost(DocumentLimits.MAX_DOCUMENT_BYTES, "я");
        JsonNode over = textDocWithChildrenPayload(maxChars + 1, "я");
        assertThat(over.toString().length()).isLessThan(DocumentLimits.MAX_DOCUMENT_BYTES);
        assertThat(utf8Bytes(over)).isGreaterThan(DocumentLimits.MAX_DOCUMENT_BYTES);
        assertThatThrownBy(() -> validateContent(over))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("Document exceeds max size");
    }

    // ── helpers ───────────────────────────────────────────────────────────

    private static void validateContent(JsonNode document) {
        VALIDATION.validateContent(document);
    }

    private static JsonNode document(JsonNode... blocks) {
        ArrayNode blocksNode = MAPPER.createArrayNode();
        for (JsonNode block : blocks) {
            blocksNode.add(block);
        }
        ObjectNode document = MAPPER.createObjectNode();
        document.put("schemaVersion", 1);
        document.set("blocks", blocksNode);
        return document;
    }

    private static JsonNode block(String type, String rawData) {
        return json("""
                {"id": "%s", "type": "%s", "version": 1, "data": %s}
                """.formatted(BLOCK_ID, type, rawData));
    }

    private static JsonNode emptyDataFor(BlockType type) {
        return switch (type) {
            case TEXT, QUOTE, CALLOUT -> json("""
                    {"children": [{"type": "text", "text": "x"}]}""");
            case HEADING -> json("""
                    {"level": 2, "children": [{"type": "text", "text": "x"}]}""");
            case DIVIDER -> json("{}");
            case MATH -> json("{\"latex\": \"x\"}");
            case YOUTUBE -> json("""
                    {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                     "videoId": "dQw4w9WgXcQ", "title": "Видео",
                     "aspectRatio": "16:9", "width": 640, "height": 360}""");
            case IMAGE, FILE -> json("{\"assetId\": \"%s\"}".formatted(BLOCK_ID));
            case AUDIO -> json("{\"assetId\": \"%s\"}".formatted(BLOCK_ID));
            case PDF -> json("{\"assetId\": \"%s\", \"fields\": [], \"annotations\": []}".formatted(BLOCK_ID));
            case EPUB -> json("{\"assetId\": \"%s\"}".formatted(BLOCK_ID));
            case DRAWING -> json("{\"strokes\": []}");
            case EXCALIDRAW, CALCULATOR -> json("{}");
            case ACTIVITY_REFERENCE -> json("{\"activityId\": 1}");
            case QUESTION_REFERENCE -> json("{\"activityId\": 1, \"questionId\": \"00000000-0000-0000-0000-000000000001\"}");
            case STICKY_NOTE -> json("{\"text\": \"x\"}");
        };
    }

    private static JsonNode[] drawingBlocks(int count) {
        JsonNode[] blocks = new JsonNode[count];
        for (int i = 0; i < count; i++) {
            ObjectNode block = MAPPER.createObjectNode();
            block.put("id", "a1b2c3d4-1111-2222-3333-%012d".formatted(i));
            block.put("type", "DRAWING");
            block.put("version", 1);
            ObjectNode data = block.putObject("data");
            data.putArray("strokes");
            blocks[i] = block;
        }
        return blocks;
    }

    private static JsonNode[] textBlocksWithPayload(int count, String payload) {
        JsonNode[] blocks = new JsonNode[count];
        for (int i = 0; i < count; i++) {
            ObjectNode block = MAPPER.createObjectNode();
            block.put("id", "a1b2c3d4-1111-2222-3333-%012d".formatted(i));
            block.put("type", "TEXT");
            block.put("version", 1);
            ObjectNode data = block.putObject("data");
            ArrayNode children = data.putArray("children");
            ObjectNode text = children.addObject();
            text.put("type", "text");
            text.put("text", payload);
            blocks[i] = block;
        }
        return blocks;
    }

    private static int utf8Bytes(JsonNode node) {
        return node.toString().getBytes(StandardCharsets.UTF_8).length;
    }

    /**
     * Один TEXT-блок с детьми-текст-нодами, чья суммарная длина контента
     * ровно {@code totalChars} (каждый ребёнок ≤ 10 000 символов — лимит
     * schema/Java-валидатора), чтобы документ оставался schema-валидным.
     */
    private static JsonNode textDocWithChildrenPayload(int totalChars, String unit) {
        ArrayNode children = MAPPER.createArrayNode();
        int remaining = totalChars;
        while (remaining > 0) {
            int chunk = Math.min(remaining, 10_000);
            ObjectNode child = children.addObject();
            child.put("type", "text");
            child.put("text", unit.repeat(chunk));
            remaining -= chunk;
        }
        ObjectNode block = MAPPER.createObjectNode();
        block.put("id", BLOCK_ID);
        block.put("type", "TEXT");
        block.put("version", 1);
        ObjectNode data = block.putObject("data");
        data.set("children", children);
        return document(block);
    }

    /**
     * Документ, сериализованный UTF-8 размер которого равен ровно {@code targetBytes}.
     * <p>
     * Размер = C + W * n + Σ(payload_i), где n — число text-детей, W — оверхед на
     * ребёнка (контент + разделитель), payload_i — их длины. C и W выводятся
     * эмпирически из двух базовых документов (n=1 и n=2), затем n и payload_i
     * подбираются так, чтобы Σ попала ровно в точку.
     */
    private static JsonNode textDocAtExactUtf8Bytes(int targetBytes) {
        int base1 = utf8Bytes(textDocWithChildren(new int[]{1}));
        int base2 = utf8Bytes(textDocWithChildren(new int[]{1, 1}));
        int w = (base2 - base1) - 1;
        int c = base1 - w - 1;
        int n = Math.max(1, (targetBytes - c) / 10_000);
        while (true) {
            int s = targetBytes - c - w * n;
            if (s >= n && s <= 10_000L * n) {
                break;
            }
            n++;
        }
        int s = targetBytes - c - w * n;
        int[] payloads = new int[n];
        for (int i = 0; i < n; i++) {
            payloads[i] = Math.min(10_000, s - (n - 1 - i));
            s -= payloads[i];
        }
        JsonNode doc = textDocWithChildren(payloads);
        int measured = utf8Bytes(doc);
        if (measured != targetBytes) {
            throw new IllegalStateException(
                    "Exact-size construction mismatch: expected " + targetBytes + " got " + measured);
        }
        return doc;
    }

    /** TEXT-документ с ровно {@code payloads.length} детьми и заданными длинами text. */
    private static JsonNode textDocWithChildren(int[] payloads) {
        ArrayNode children = MAPPER.createArrayNode();
        for (int p : payloads) {
            ObjectNode child = children.addObject();
            child.put("type", "text");
            child.put("text", "x".repeat(p));
        }
        ObjectNode block = MAPPER.createObjectNode();
        block.put("id", BLOCK_ID);
        block.put("type", "TEXT");
        block.put("version", 1);
        ObjectNode data = block.putObject("data");
        data.set("children", children);
        return document(block);
    }

    private static int largestCharsWithUtf8SizeAtMost(int targetBytes, String unit) {
        int lo = 0;
        int hi = targetBytes;
        while (lo < hi) {
            int mid = (lo + hi + 1) >>> 1;
            if (utf8Bytes(textDocWithChildrenPayload(mid, unit)) <= targetBytes) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        return lo;
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
