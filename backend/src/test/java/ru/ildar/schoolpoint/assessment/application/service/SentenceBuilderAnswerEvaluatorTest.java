package ru.ildar.schoolpoint.assessment.application.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.common.exception.BusinessException;

/**
 * Контракт оценки ответа конструктора предложений.
 *
 * <p>Серверный источник истины для локального предпросмотра урока: фронтенд-зеркало
 * {@code features/question-player/lib/answerCheck.ts}
 * ({@code isSentenceBuilderAnswerCorrect}) обязано повторять эти правила.
 * Тест фиксирует именно те случаи, на которых зеркало строит вердикт.
 */
class SentenceBuilderAnswerEvaluatorTest {

    private SentenceBuilderAnswerEvaluator evaluator;

    @BeforeEach
    void setUp() {
        evaluator = new SentenceBuilderAnswerEvaluator();
    }

    private SentenceBuilderContent content() {
        return new SentenceBuilderContent(
                List.of(
                        new SentenceToken("t1", "I"),
                        new SentenceToken("t2", "work"),
                        new SentenceToken("t3", "every")
                ),
                null);
    }

    @Test
    void canonicalOrder_isCorrect() {
        assertTrue(evaluator.isCorrect(content(), List.of("t1", "t2", "t3")));
    }

    @Test
    void swappedOrder_isIncorrect() {
        assertFalse(evaluator.isCorrect(content(), List.of("t2", "t1", "t3")));
        assertFalse(evaluator.isCorrect(content(), List.of("t3", "t2", "t1")));
    }

    @Test
    void comparesIds_notTexts() {
        // Одинаковые слова с разными id — порядок определяется id, а не текстом.
        SentenceBuilderContent duplicated = new SentenceBuilderContent(
                List.of(
                        new SentenceToken("t1", "the"),
                        new SentenceToken("t2", "the")
                ),
                null);

        assertTrue(evaluator.isCorrect(duplicated, List.of("t1", "t2")));
        assertFalse(evaluator.isCorrect(duplicated, List.of("t2", "t1")));
    }

    @Test
    void wrongNumberOfTokens_isRejected() {
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(content(), List.of("t1", "t2")));
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(content(), List.of("t1", "t2", "t3", "t1")));
    }

    @Test
    void unknownTokenId_isRejected() {
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(content(), List.of("t1", "t2", "nope")));
    }

    @Test
    void duplicateTokenId_isRejected() {
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(content(), List.of("t1", "t1", "t3")));
    }

    @Test
    void blankTokenId_isRejected() {
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(content(), List.of("t1", "  ", "t3")));
    }

    @Test
    void nullAnswer_isRejected() {
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(content(), null));
    }

    @Test
    void missingContent_isRejected() {
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(null, List.of("t1")));
        assertThrows(BusinessException.class, () -> evaluator.isCorrect(
                new SentenceBuilderContent(null, null), List.of("t1")));
    }
}
