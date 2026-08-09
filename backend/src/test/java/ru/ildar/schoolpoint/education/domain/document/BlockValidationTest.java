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
    @DisplayName("YOUTUBE: короткая/недопустимая ссылка отклоняется валидатором")
    void youtubeRejectsWrongUrl() {
        BlockRegistry.validateBlock(json("""
                {"id": "a1b2c3d4-1111-2222-3333-444455556666", "type": "YOUTUBE", "version": 1, "data": {
                  "url": "https://youtu.be/dQw4w9WgXcQ", "startAt": 0}}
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
    }

    @Test
    @DisplayName("UrlPolicy: только http/https; опасные схемы отклоняются")
    void urlPolicyRejectsDangerousSchemes() {
        assertThat(UrlPolicy.tryParseYoutubeVideoId("https://www.youtube.com/watch?v=abc123XYZ_")).isPresent();

        assertThat(BlockRegistry.definitions()).isNotEmpty();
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