package ru.ildar.schoolpoint.assessment.application.dto.sentence;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SentenceBuilderContentJsonTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private List<SentenceToken> tokens() {
        return List.of(
                new SentenceToken("t1", "I"),
                new SentenceToken("t2", "work")
        );
    }

    @Test
    void serializesPresentationOrderWhenPresent() throws Exception {
        String json = objectMapper.writeValueAsString(new SentenceBuilderContent(
                tokens(), List.of("t2", "t1")));

        assertTrue(json.contains("\"presentationOrder\":[\"t2\",\"t1\"]"));
    }

    @Test
    void omitsPresentationOrderWhenNull() throws Exception {
        String json = objectMapper.writeValueAsString(new SentenceBuilderContent(tokens(), null));

        assertFalse(json.contains("presentationOrder"));
        assertTrue(json.contains("\"tokens\""));
    }

    @Test
    void readsLegacyJsonWithoutPresentationOrder() throws Exception {
        SentenceBuilderContent content = objectMapper.readValue(
                "{\"tokens\":[{\"id\":\"t1\",\"text\":\"I\"},{\"id\":\"t2\",\"text\":\"work\"}]}",
                SentenceBuilderContent.class);

        assertNull(content.presentationOrder());
        assertEquals(tokens(), content.tokens());
    }

    @Test
    void roundTripsBothFields() throws Exception {
        SentenceBuilderContent original = new SentenceBuilderContent(
                tokens(), List.of("t2", "t1"));

        SentenceBuilderContent restored = objectMapper.readValue(
                objectMapper.writeValueAsString(original), SentenceBuilderContent.class);

        assertEquals(original, restored);
    }
}
