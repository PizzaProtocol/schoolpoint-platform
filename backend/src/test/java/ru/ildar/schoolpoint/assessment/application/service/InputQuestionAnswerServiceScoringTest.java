package ru.ildar.schoolpoint.assessment.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class InputQuestionAnswerServiceScoringTest {

    @Test
    void scoring_threeInputsTenPoints() {
        assertEquals(0, InputQuestionAnswerService.score(10, 0, 3));
        assertEquals(3, InputQuestionAnswerService.score(10, 1, 3));
        assertEquals(7, InputQuestionAnswerService.score(10, 2, 3));
        assertEquals(10, InputQuestionAnswerService.score(10, 3, 3));
    }

    @Test
    void scoring_twoInputsTwoPoints() {
        assertEquals(0, InputQuestionAnswerService.score(2, 0, 2));
        assertEquals(1, InputQuestionAnswerService.score(2, 1, 2));
        assertEquals(2, InputQuestionAnswerService.score(2, 2, 2));
    }

    @Test
    void scoring_roundsHalfUp() {
        assertEquals(3, InputQuestionAnswerService.score(5, 1, 2));
        assertEquals(8, InputQuestionAnswerService.score(5, 3, 2));
    }

    @Test
    void scoring_fullPoints() {
        assertEquals(10, InputQuestionAnswerService.score(10, 1, 1));
        assertEquals(7, InputQuestionAnswerService.score(7, 1, 1));
    }

    @Test
    void scoring_guardsInvalidInput() {
        assertEquals(0, InputQuestionAnswerService.score(0, 1, 1));
        assertEquals(0, InputQuestionAnswerService.score(10, 0, 0));
        assertEquals(0, InputQuestionAnswerService.score(-5, 1, 1));
    }
}