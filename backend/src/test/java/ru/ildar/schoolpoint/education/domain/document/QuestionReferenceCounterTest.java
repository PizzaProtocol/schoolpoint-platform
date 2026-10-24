package ru.ildar.schoolpoint.education.domain.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Семантика подсчёта {@code QUESTION_REFERENCE} в содержимом рабочей копии урока
 * (ADR-017): блоки верхнего уровня, повторные размещения считаются отдельно,
 * битые ссылки учитываются, вложенные упоминания типа — нет.
 */
@DisplayName("QuestionReferenceCounter: actual readiness units in lesson content")
class QuestionReferenceCounterTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static ObjectNode block(String type) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("type", type);
        return node;
    }

    private static ObjectNode questionRef(String questionId) {
        ObjectNode node = block("QUESTION_REFERENCE");
        node.put("activityId", 1);
        node.put("questionId", questionId);
        return node;
    }

    private static ObjectNode document(JsonNode... blocks) {
        ArrayNode array = MAPPER.createArrayNode();
        for (JsonNode b : blocks) {
            array.add(b);
        }
        ObjectNode content = MAPPER.createObjectNode();
        content.put("schemaVersion", 1);
        content.set("blocks", array);
        return content;
    }

    @Test
    @DisplayName("empty editor content counts as 0")
    void emptyEditor() {
        assertThat(QuestionReferenceCounter.count(document())).isZero();
        assertThat(QuestionReferenceCounter.count(null)).isZero();
        assertThat(QuestionReferenceCounter.count(MAPPER.createObjectNode())).isZero();
    }

    @Test
    @DisplayName("exactly 1 and exactly 3 placements")
    void oneAndThreePlacements() {
        assertThat(QuestionReferenceCounter.count(document(questionRef("q1")))).isEqualTo(1);
        assertThat(QuestionReferenceCounter.count(document(
                questionRef("q1"), questionRef("q2"), questionRef("q3")))).isEqualTo(3);
    }

    @Test
    @DisplayName("repeated placement of the same question increments the counter")
    void repeatedSameQuestionCountsTwice() {
        JsonNode content = document(questionRef("same-question"), questionRef("same-question"));
        assertThat(QuestionReferenceCounter.count(content)).isEqualTo(2);
    }

    @Test
    @DisplayName("broken link still counts: presence of the block is enough")
    void brokenLinkStillCounts() {
        // questionId refers to a deleted library entity — no existence check here
        assertThat(QuestionReferenceCounter.count(document(questionRef("deleted-question"))))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("repeated parsing of the same document is stable")
    void repeatedParseIsStable() throws Exception {
        String json = document(questionRef("q1"), questionRef("q2"), questionRef("q3")).toString();
        JsonNode first = MAPPER.readTree(json);
        JsonNode second = MAPPER.readTree(json);
        assertThat(QuestionReferenceCounter.count(first)).isEqualTo(3);
        assertThat(QuestionReferenceCounter.count(second)).isEqualTo(3);
    }

    @Test
    @DisplayName("nested mentions of QUESTION_REFERENCE are not counted")
    void nestedMentionsIgnored() {
        ObjectNode nested = block("TEXT");
        ObjectNode data = MAPPER.createObjectNode();
        data.put("type", "QUESTION_REFERENCE");
        ArrayNode children = MAPPER.createArrayNode();
        ObjectNode child = MAPPER.createObjectNode();
        child.put("type", "QUESTION_REFERENCE");
        children.add(child);
        data.set("children", children);
        nested.set("data", data);

        ObjectNode content = document(nested, questionRef("q1"));
        // only the top-level QUESTION_REFERENCE block counts
        assertThat(QuestionReferenceCounter.count(content)).isEqualTo(1);
    }

    @Test
    @DisplayName("mixed block types: only QUESTION_REFERENCE units are counted")
    void mixedBlockTypes() {
        assertThat(QuestionReferenceCounter.count(document(
                block("TEXT"),
                questionRef("q1"),
                block("ACTIVITY_REFERENCE"),
                questionRef("q2"),
                block("HEADING")))).isEqualTo(2);
    }
}
