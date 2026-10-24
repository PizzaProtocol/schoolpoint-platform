package ru.ildar.schoolpoint.assessment.application.service;

import java.util.List;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SentencePresentationOrderTest {

    private final List<SentenceToken> canonical = List.of(
            new SentenceToken("t1", "I"),
            new SentenceToken("t2", "work"),
            new SentenceToken("t3", "every"),
            new SentenceToken("t4", "day")
    );

    @Test
    void acceptsExactPermutation() {
        List<String> order = List.of("t3", "t1", "t4", "t2");

        assertTrue(SentencePresentationOrder.isValid(canonical, order));
        assertEquals(order, SentencePresentationOrder.apply(canonical, order).stream()
                .map(SentenceToken::id)
                .toList());
    }

    @Test
    void canonicalOrderIsAValidPresentationOrder() {
        List<String> order = List.of("t1", "t2", "t3", "t4");

        assertTrue(SentencePresentationOrder.isValid(canonical, order));
        assertEquals(order, SentencePresentationOrder.apply(canonical, order).stream()
                .map(SentenceToken::id)
                .toList());
    }

    @Test
    void rejectsMissingDuplicateAndUnknownIds() {
        assertFalse(SentencePresentationOrder.isValid(canonical, List.of("t1", "t2", "t3")));
        assertFalse(SentencePresentationOrder.isValid(canonical, List.of("t1", "t1", "t3", "t4")));
        assertFalse(SentencePresentationOrder.isValid(canonical, List.of("t1", "t2", "t3", "unknown")));
        assertFalse(SentencePresentationOrder.isValid(canonical, java.util.Arrays.asList("t1", "t2", "t3", null)));
    }

    @Test
    void rejectsEmptyAndNullOrder() {
        assertFalse(SentencePresentationOrder.isValid(canonical, List.of()));
        assertFalse(SentencePresentationOrder.isValid(canonical, null));
        assertFalse(SentencePresentationOrder.isValid(null, List.of("t1")));
    }

    @Test
    void applyReturnsNullForAbsentOrInvalidOrder() {
        assertNull(SentencePresentationOrder.apply(canonical, null));
        assertNull(SentencePresentationOrder.apply(canonical, List.of()));
        assertNull(SentencePresentationOrder.apply(canonical, List.of("t1", "t2")));
    }
}
