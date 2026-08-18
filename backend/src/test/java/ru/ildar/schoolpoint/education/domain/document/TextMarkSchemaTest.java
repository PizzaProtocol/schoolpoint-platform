package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Регрессия синхронизации: TEXT/HEADING/QUOTE/CALLOUT используют идентичный
 * контракт textNode (включая marks oneOf: legacy strings + textColor + fontSize).
 * Схемы инлайнят определения без $ref — любое расхождение должно ломать тест.
 */
@DisplayName("Text AST schema sync: textNode-контракт идентичен во всех 4 схемах")
class TextMarkSchemaTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    @DisplayName("textNode (включая marks) байт-эквивалентен во всех 4 блок-схемах")
    void textNodeDefinitionIsIdenticalAcrossSchemas() throws Exception {
        JsonNode text = textNode("block-text.json");
        JsonNode heading = textNode("block-heading.json");
        JsonNode quote = textNode("block-quote.json");
        JsonNode callout = textNode("block-callout.json");

        assertThat(heading).isEqualTo(text);
        assertThat(quote).isEqualTo(text);
        assertThat(callout).isEqualTo(text);
    }

    @Test
    @DisplayName("marks: oneOf содержит legacy enum + textColor + fontSize с каноническими правилами")
    void marksContractHasAllThreeBranches() throws Exception {
        JsonNode marks = marks("block-text.json");

        assertThat(marks.path("type").asText()).isEqualTo("array");
        assertThat(marks.path("maxItems").asInt()).isEqualTo(8);
        assertThat(marks.path("uniqueItems").asBoolean()).isTrue();

        JsonNode oneOf = marks.path("items").path("oneOf");
        assertThat(oneOf.isArray()).isTrue();
        assertThat(oneOf).hasSize(3);

        JsonNode legacy = oneOf.get(0);
        assertThat(legacy.path("type").asText()).isEqualTo("string");
        assertThat(legacy.path("enum"))
                .extracting(JsonNode::asText)
                .containsExactly("bold", "italic", "underline", "strikethrough", "inlineCode");

        JsonNode textColor = oneOf.get(1);
        assertThat(textColor.path("type").asText()).isEqualTo("object");
        assertThat(textColor.path("additionalProperties").asBoolean()).isFalse();
        assertThat(textColor.path("required")).extracting(JsonNode::asText).containsExactly("type", "color");
        assertThat(textColor.path("properties").path("type").path("const").asText()).isEqualTo("textColor");
        assertThat(textColor.path("properties").path("color").path("pattern").asText())
                .isEqualTo("^#[0-9A-Fa-f]{6}$");

        JsonNode fontSize = oneOf.get(2);
        assertThat(fontSize.path("type").asText()).isEqualTo("object");
        assertThat(fontSize.path("additionalProperties").asBoolean()).isFalse();
        assertThat(fontSize.path("required")).extracting(JsonNode::asText).containsExactly("type", "value");
        assertThat(fontSize.path("properties").path("type").path("const").asText()).isEqualTo("fontSize");
        assertThat(fontSize.path("properties").path("value").path("type").asText()).isEqualTo("integer");
        assertThat(fontSize.path("properties").path("value").path("minimum").asInt()).isEqualTo(8);
        assertThat(fontSize.path("properties").path("value").path("maximum").asInt()).isEqualTo(96);
    }

    private static JsonNode textNode(String resource) throws IOException {
        return schema(resource).path("definitions").path("textNode");
    }

    private static JsonNode marks(String resource) throws IOException {
        return textNode(resource).path("properties").path("marks");
    }

    private static JsonNode schema(String resource) throws IOException {
        try (InputStream in = DocumentSchemaValidator.class.getClassLoader()
                .getResourceAsStream("document-schema/" + resource)) {
            if (in == null) {
                throw new IllegalStateException("Missing schema resource: " + resource);
            }
            return MAPPER.readTree(in);
        }
    }
}
