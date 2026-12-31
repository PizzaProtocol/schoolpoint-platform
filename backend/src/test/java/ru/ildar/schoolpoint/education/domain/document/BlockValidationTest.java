package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.application.service.LessonDocumentValidationService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("SchoolPoint Document AST: реестр блоков и валидация")
class BlockValidationTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    @DisplayName("Валидный документ с TEXT+HEADING+MATH проходит без ошибок")
    void validDocumentPasses() {
        JsonNode document = json("""
                {
                  "schemaVersion": 1,
                  "blocks": [
                    {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
                      "children": [{"type": "text", "text": "Привет"}]}},
                    {"id": "a1b2c3d4-1111-2222-3333-444455556667", "type": "HEADING", "version": 1, "data": {
                      "level": 2, "children": [{"type": "text", "text": "Заголовок"}]}},
                    {"id": "a1b2c3d4-1111-2222-3333-444455556668", "type": "MATH", "version": 1, "data": {"latex": "x^2"}}
                  ]
                }
                """);

        assertThatCode(() -> new LessonDocumentValidationService().validateContent(document))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Валидный документ с legacy и object marks (textColor/fontSize) проходит")
    void validDocumentWithMarksPasses() {
        JsonNode document = json("""
                {
                  "schemaVersion": 1,
                  "blocks": [
                    {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
                      "children": [{"type": "text", "text": "Привет", "marks": [
                        "bold", "italic", {"type": "textColor", "color": "#ff5733"}, {"type": "fontSize", "value": 24}]}]}},
                    {"id": "a1b2c3d4-1111-2222-3333-444455556667", "type": "HEADING", "version": 1, "data": {
                      "level": 2, "children": [{"type": "text", "text": "Заголовок", "marks": [
                        {"type": "textColor", "color": "#123ABC"}, {"type": "fontSize", "value": 20}]}]}}
                  ]
                }
                """);

        assertThatCode(() -> new LessonDocumentValidationService().validateContent(document))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Неизвестный тип блока отклоняется")
    void unknownBlockTypeRejected() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "WIZARD", "version": 1, "data": {}}]}
                """);

        assertThatThrownBy(() -> validate(document))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("$.blocks[0].type");
    }

    @Test
    @DisplayName("Отключённый блок (EXCALIDRAW) отклоняется")
    void disabledBlockRejected() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "EXCALIDRAW", "version": 1, "data": {}}]}
                """);

        assertThatThrownBy(() -> validate(document))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("not supported yet");
    }

    @Test
    @DisplayName("Несовпадение версии схемы блока отклоняется")
    void unsupportedBlockVersionRejected() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 99, "data": {
                  "children": [{"text": "x"}]}}]}
                """);

        assertThatThrownBy(() -> validate(document))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("$.blocks[0].version");
    }

    @Test
    @DisplayName("Пустой TEXT-блок валиден структурно, но не содержательный")
    void emptyTextBlockValidButNotMeaningful() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {"children": [{"type": "text", "text": "   "}]}}
                """);

        assertThatCode(() -> BlockRegistry.validateBlock(block)).doesNotThrowAnyException();
        assertThat(MeaningfulContentPolicy.isMeaningful(block)).isFalse();
    }

    @Test
    @DisplayName("DIVIDER не содержателен, YOUTUBE с ссылкой содержателен")
    void meaningfulPolicy() {
        assertThat(MeaningfulContentPolicy.isMeaningful(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "DIVIDER", "version": 1, "data": {}}
                """))).isFalse();

        JsonNode youtube = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1,
                 "data": {"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}}
                """);
        assertThat(MeaningfulContentPolicy.isMeaningful(youtube)).isTrue();
    }

    @Test
    @DisplayName("YOUTUBE: поддерживаемые и опасные URL корректно валидируются")
    void youtubeValidatesSupportedAndDangerousUrls() {
        BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {
                  "url": "https://youtu.be/dQw4w9WgXcQ", "videoId": "dQw4w9WgXcQ",
                  "title": "Учебное видео", "startTime": 0, "aspectRatio": "16:9",
                  "width": 640, "height": 360, "controls": true, "allowFullscreen": true}}
                """));
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {"url": "javascript:alert(1)"}}
                """)))
                .isInstanceOf(BlockValidationException.class);
    }

    @Test
    @DisplayName("Normalizer: из youtu.be извлекается videoId и домен canonical-изируется")
    void normalizerDerivesVideoId() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {
                  "url": "https://youtu.be/dQw4w9WgXcQ"}}]}
                """);
        BlockNormalizer.normalize(document);

        JsonNode data = document.path("blocks").get(0).path("data");
        assertThat(data.path("videoId").asText()).isEqualTo("dQw4w9WgXcQ");
        assertThat(data.path("url").asText())
                .isEqualTo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        assertThat(data.path("title").asText()).isEqualTo("dQw4w9WgXcQ");
        assertThat(data.path("aspectRatio").asText()).isEqualTo("16:9");
        assertThat(data.path("width").asInt()).isEqualTo(640);
        assertThat(data.path("height").asInt()).isEqualTo(360);
        assertThat(data.path("controls").asBoolean()).isTrue();
        assertThat(data.path("allowFullscreen").asBoolean()).isTrue();
    }

    @Test
    @DisplayName("UrlPolicy: только http/https; опасные схемы отклоняются")
    void urlPolicyRejectsDangerousSchemes() {
        assertThat(UrlPolicy.tryParseYoutubeVideoId("https://www.youtube.com/watch?v=abc123XYZ_")).isPresent();

        assertThatThrownBy(() -> validateYoutubeUrl("javascript:alert(1)"))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateYoutubeUrl("data:text/html,<script>alert(1)</script>"))
                .isInstanceOf(BlockValidationException.class);
        assertThatThrownBy(() -> validateYoutubeUrl("vbscript:alert(1)"))
                .isInstanceOf(BlockValidationException.class);

        assertThatCode(() -> validateYoutubeUrl("https://www.youtube.com/watch?v=abc123XYZ_"))
                .doesNotThrowAnyException();
        assertThatCode(() -> validateYoutubeUrl("https://youtu.be/dQw4w9WgXcQ"))
                .doesNotThrowAnyException();
    }

    // ── BlockRegistry как строгая validation boundary ─────────────────────

    @Test
    @DisplayName("Registry: корректный TEXT-блок (строковый id, integral version=1) проходит")
    void registryValidTextBlockPasses() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": {
                  "children": [{"type": "text", "text": "Привет"}]}}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Registry: корректный DRAWING-блок проходит")
    void registryValidDrawingBlockPasses() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "DRAWING", "version": 1, "data": {
                  "strokes": [{"id": "b2c3d4e5-1111-2222-3333-444455556666", "color": "#5c6bc0", "width": 3,
                    "points": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}]}}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Registry: version=1 как integral JSON number проходит")
    void registryIntegerVersionPasses() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "DIVIDER", "version": 1, "data": {}}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Registry: null-блок и не-object блоки отклоняются без NPE")
    void registryNullAndNonObjectBlocksRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(null))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("JSON object");
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("null")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("JSON object");
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("[1, 2]")))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("JSON object");
    }

    @Test
    @DisplayName("Registry: id отсутствует или не строка — отклоняется")
    void registryInvalidIdRejected() {
        assertRegistryRejects("""
                {"type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": null, "type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": 123, "type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": true, "type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": {"a": 1}, "type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": [1], "type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": "", "type": "TEXT", "version": 1, "data": {}}""", "id");
        assertRegistryRejects("""
                {"id": "   ", "type": "TEXT", "version": 1, "data": {}}""", "id");
    }

    @Test
    @DisplayName("Registry: version отсутствует или не integral number — отклоняется")
    void registryInvalidVersionRejected() {
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "data": {}}""", "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": null, "data": {}}""",
                "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1.0, "data": {}}""",
                "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1.5, "data": {}}""",
                "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": "1", "data": {}}""",
                "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": true, "data": {}}""",
                "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": {}, "data": {}}""",
                "integer version");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": [], "data": {}}""",
                "integer version");
    }

    @Test
    @DisplayName("Registry: version вне int range отклоняется")
    void registryVersionOutOfIntRangeRejected() {
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 2147483648, "data": {}}""",
                "out of int range");
    }

    @Test
    @DisplayName("Registry: неизвестный тип и disabled-блоки отклоняются")
    void registryUnknownAndDisabledTypesRejected() {
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "WIZARD", "version": 1, "data": {}}""",
                "Unknown block type");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "EXCALIDRAW", "version": 1, "data": {}}""",
                "not supported yet");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "CALCULATOR", "version": 1, "data": {}}""",
                "not supported yet");
    }

    @Test
    @DisplayName("Registry: data отсутствует или не object — отклоняется")
    void registryInvalidDataRejected() {
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1}""",
                "object data payload");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": null}""",
                "object data payload");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": [1]}""",
                "object data payload");
        assertRegistryRejects("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "TEXT", "version": 1, "data": "x"}""",
                "object data payload");
    }

    private static void assertRegistryRejects(String rawBlock, String messagePart) {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json(rawBlock)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining(messagePart);
    }

    // ── ACTIVITY_REFERENCE tests ────────────────────────────────────────

    @Test
    @DisplayName("Валидный ACTIVITY_REFERENCE блок проходит")
    void validActivityReferenceBlockPasses() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 542}}]}
                """);
        assertThatCode(() -> validate(document)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE с полными данными проходит")
    void activityReferenceWithFullDataPasses() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {
                  "activityId": 542, "title": "Решение уравнения", "activityType": "TASK",
                  "difficulty": "MEDIUM", "basePoints": 100, "questionCount": 5}}]}
                """);
        assertThatCode(() -> validate(document)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE без activityId отклоняется")
    void activityReferenceWithoutActivityIdRejected() {
        JsonNode document = json("""
                {"schemaVersion": 1, "blocks": [{"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {}}]}
                """);
        assertThatThrownBy(() -> validate(document))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("activityId");
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE с activityId=0 отклоняется")
    void activityReferenceWithZeroActivityIdRejected() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 0}}
                """);
        assertThatThrownBy(() -> BlockRegistry.validateBlock(block))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("activityId must be >= 1");
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE с невалидным activityType отклоняется")
    void activityReferenceWithInvalidActivityTypeRejected() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 1, "activityType": "INVALID"}}
                """);
        assertThatThrownBy(() -> BlockRegistry.validateBlock(block))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("invalid activityType");
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE с невалидным difficulty отклоняется")
    void activityReferenceWithInvalidDifficultyRejected() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 1, "difficulty": "IMPOSSIBLE"}}
                """);
        assertThatThrownBy(() -> BlockRegistry.validateBlock(block))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("invalid difficulty");
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE с basePoints > 10000 отклоняется")
    void activityReferenceWithBasePointsOutOfRangeRejected() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 1, "basePoints": 99999}}
                """);
        assertThatThrownBy(() -> BlockRegistry.validateBlock(block))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("basePoints must be in");
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE является meaningful")
    void activityReferenceIsMeaningful() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 542}}
                """);
        assertThat(MeaningfulContentPolicy.isMeaningful(block)).isTrue();
    }

    @Test
    @DisplayName("ACTIVITY_REFERENCE с activityId=0 не является meaningful")
    void activityReferenceWithZeroActivityIdNotMeaningful() {
        JsonNode block = json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "ACTIVITY_REFERENCE", "version": 1, "data": {"activityId": 0}}
                """);
        assertThat(MeaningfulContentPolicy.isMeaningful(block)).isFalse();
    }

    @Test
    @DisplayName("IMAGE с валидным width проходит")
    void imageWithValidWidthPasses() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "IMAGE", "version": 1, "data": {"assetId": "a1b2c3d4-1111-2222-3333-444455556666", "width": 640}}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("IMAGE без width проходит (опциональное поле)")
    void imageWithoutWidthPasses() {
        assertThatCode(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "IMAGE", "version": 1, "data": {"assetId": "a1b2c3d4-1111-2222-3333-444455556666"}}
                """))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("IMAGE с width вне диапазона отклоняется")
    void imageWithOutOfRangeWidthRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "IMAGE", "version": 1, "data": {"assetId": "a1b2c3d4-1111-2222-3333-444455556666", "width": 0}}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width out of range");
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "IMAGE", "version": 1, "data": {"assetId": "a1b2c3d4-1111-2222-3333-444455556666", "width": 4001}}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width out of range");
    }

    @Test
    @DisplayName("IMAGE с нецелочисленным width отклоняется")
    void imageWithNonIntegerWidthRejected() {
        assertThatThrownBy(() -> BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "IMAGE", "version": 1, "data": {"assetId": "a1b2c3d4-1111-2222-3333-444455556666", "width": 640.5}}
                """)))
                .isInstanceOf(BlockValidationException.class)
                .hasMessageContaining("width must be an integer");
    }

    private static void validateYoutubeUrl(String url) {
        UrlPolicy.parseYoutubeVideoId(url);
    }

    private static void validate(JsonNode document) {
        new LessonDocumentValidationService().validateContent(document);
    }

    private static JsonNode json(String raw) {
        try {
            return MAPPER.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
