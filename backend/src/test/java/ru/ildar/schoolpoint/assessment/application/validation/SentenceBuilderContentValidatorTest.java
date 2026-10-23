package ru.ildar.schoolpoint.assessment.application.validation;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SentenceBuilderContentValidatorTest {

    private SentenceBuilderContentValidator validator;

    @BeforeEach
    void setUp() {
        validator = new SentenceBuilderContentValidator();
    }

    private List<SentenceToken> tokens() {
        return List.of(
                new SentenceToken("t1", "I"),
                new SentenceToken("t2", "work"),
                new SentenceToken("t3", "every")
        );
    }

    @Test
    void acceptsLegacyContentWithoutPresentationOrder() {
        assertDoesNotThrow(() -> validator.validate(new SentenceBuilderContent(tokens(), null)));
    }

    @Test
    void acceptsValidPresentationOrder() {
        assertDoesNotThrow(() -> validator.validate(
                new SentenceBuilderContent(tokens(), List.of("t3", "t1", "t2"))));
    }

    @Test
    void acceptsEmptyPresentationOrderAsAbsent() {
        assertDoesNotThrow(() -> validator.validate(
                new SentenceBuilderContent(tokens(), List.of())));
    }

    @Test
    void rejectsOrderWithMissingToken() {
        assertThrows(BusinessException.class, () -> validator.validate(
                new SentenceBuilderContent(tokens(), List.of("t1", "t2"))));
    }

    @Test
    void rejectsOrderWithDuplicateToken() {
        assertThrows(BusinessException.class, () -> validator.validate(
                new SentenceBuilderContent(tokens(), List.of("t1", "t1", "t2"))));
    }

    @Test
    void rejectsOrderWithUnknownToken() {
        assertThrows(BusinessException.class, () -> validator.validate(
                new SentenceBuilderContent(tokens(), List.of("t1", "t2", "unknown"))));
    }
}
