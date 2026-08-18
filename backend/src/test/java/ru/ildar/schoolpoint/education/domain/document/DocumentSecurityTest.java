package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("Document security: недопустимые блоки, схемы URL и лимиты отклоняются")
class DocumentSecurityTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String UUID1 = "a1b2c3d4-1111-2222-3333-444455556666";

    @Test
    @DisplayName("Неизвестный тип блока → BlockValidationException")
    void unknownBlockTypeRejected() {
        assertThatThrownBy(() -> validate(json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"WIZARD","version":1,"data":{}}]}
                """.formatted(UUID1))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Disabled-блоки EXCALIDRAW и CALCULATOR → отклоняются")
    void disabledBlocksRejected() {
        for (String type : new String[]{"EXCALIDRAW", "CALCULATOR"}) {
            assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                    {"id":"%s","type":"%s","version":1,"data":{}}
                    """.formatted(UUID1, type))))
                    .isInstanceOf(BlockValidationException.class)
                    .hasMessageContaining("not supported yet");
        }

        JsonNode document = json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"EXCALIDRAW","version":1,"data":{}}]}
                """.formatted(UUID1));
        assertThatThrownBy(() -> validate(document))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Неизвестная schema-версия документа (schemaVersion=2) → rejected")
    void unknownDocumentSchemaVersionRejected() {
        assertThatThrownBy(() -> validate(json("""
                {"schemaVersion":2,"blocks":[{"id":"%s","type":"TEXT","version":1,"data":{"children":[{"type":"text","text":"x"}]}}]}
                """.formatted(UUID1))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Несовпадающая version блока (v99) → rejected")
    void unsupportedBlockVersionRejected() {
        assertThatThrownBy(() -> validate(json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"TEXT","version":99,"data":{"children":[{"type":"text","text":"x"}]}}]}
                """.formatted(UUID1))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Опасные схемы URL в link-ноде (javascript:/data:/vbscript:) → rejected")
    void dangerousUrlSchemesRejected() {
        for (String url : new String[]{"javascript:alert(1)", "data:text/html;base64,PHNjcmlwdD4=",
                "vbscript:msgbox(1)", "file:///etc/passwd", "ftp://host/x"}) {
            JsonNode document = json("""
                    {"schemaVersion":1,"blocks":[{"id":"%s","type":"TEXT","version":1,"data":{"children":[
                      {"type":"link","url":"%s","children":[{"type":"text","text":"click"}]}]}}]}
                    """.formatted(UUID1, url));
            assertThatThrownBy(() -> validate(document))
                    .as("URL должен быть отклонён: %s", url)
                    .isInstanceOf(BlockValidationException.class);
        }
    }

    @Test
    @DisplayName("Безопасные http/https ссылки проходят")
    void safeUrlsPass() {
        validate(json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"TEXT","version":1,"data":{"children":[
                  {"type":"link","url":"https://example.com/docs","children":[{"type":"text","text":"docs"}]}]}}]}
                """.formatted(UUID1)));
    }

    @Test
    @DisplayName("Не-YouTube URL в YOUTUBE-блоке отклоняется")
    void nonYoutubeUrlRejected() {
        assertThatThrownBy(() -> validate(json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"YOUTUBE","version":1,"data":{"url":"https://evil.example.com/v"}}]}
                """.formatted(UUID1))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Некорректный object-mark (textColor: named color) → rejected")
    void invalidObjectMarkRejected() {
        assertThatThrownBy(() -> validate(json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"TEXT","version":1,"data":{"children":[
                  {"type":"text","text":"x","marks":[{"type":"textColor","color":"red"}]}]}}]}
                """.formatted(UUID1))))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Превышен размер документа (>512KB) → reject")
    void oversizedDocumentRejected() {
        // 600k символов (Юникод) уже дают > 512KB в сериализованном виде
        String text = "ص".repeat(600_000);
        JsonNode doc = docWithText(text);
        assertThatThrownBy(() -> validate(doc))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("size");
    }

    @Test
    @DisplayName("Превышен размер текстовой ноды (>10 000 символов) → reject")
    void oversizedTextNodeRejected() {
        String longText = "x".repeat(DocumentLimits.MAX_TEXT_NODE_LENGTH + 1);
        assertThatThrownBy(() -> validate(docWithText(longText)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("max length");
    }

    @Test
    @DisplayName("Слишком много дочерних узлов AST (>256 siblings) → reject")
    void tooManySiblingsRejected() {
        StringBuilder children = new StringBuilder();
        for (int i = 0; i < 257; i++) {
            if (i > 0) {
                children.append(',');
            }
            children.append("{\"type\":\"text\",\"text\":\"x\"}");
        }
        JsonNode doc = json("""
                {"schemaVersion":1,"blocks":[{"id":"%s","type":"TEXT","version":1,"data":{"children":[%s]}}]}
                """.formatted(UUID1, children));
        assertThatThrownBy(() -> validate(doc))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("children");
    }

    @Test
    @DisplayName("Path traversal/id не-UUID в блоке → reject")
    void invalidBlockIdRejected() {
        assertThatThrownBy(() -> validate(json("""
                {"schemaVersion":1,"blocks":[{"id":"not-a-uuid","type":"TEXT","version":1,"data":{"children":[{"type":"text","text":"x"}]}}]}
                """)))
                .isInstanceOf(BlockValidationException.class);
    }

    // ── helpers ─────────────────────────────────────────────────────────

    private static void validate(JsonNode document) {
        DocumentSchemaValidator.validateDocument(document);
        for (JsonNode block : document.get("blocks")) {
            BlockRegistry.validateBlock(block);
        }
    }

    private static JsonNode docWithText(String text) {
        try {
            return json("""
                    {"schemaVersion":1,"blocks":[{"id":"%s","type":"TEXT","version":1,"data":{"children":[{"type":"text","text":"%s"}]}}]}
                    """.formatted(UUID1, text.replace("\\", "\\\\").replace("\"", "\\\"")));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}