package ru.ildar.schoolpoint.question.service;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.question.dto.CreateOptionRequest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AdminQuestionServiceValidationTest {

    private static List<CreateOptionRequest> options(String... texts) {
        java.util.List<CreateOptionRequest> list = new java.util.ArrayList<>();
        for (int i = 0; i < texts.length; i++) {
            list.add(new CreateOptionRequest(texts[i], i == 0, i + 1));
        }
        return list;
    }

    private static List<CreateOptionRequest> optionsWithCorrectCount(int total, int correctCount) {
        java.util.List<CreateOptionRequest> list = new java.util.ArrayList<>();
        for (int i = 0; i < total; i++) {
            list.add(new CreateOptionRequest("Option " + (i + 1), i < correctCount, i + 1));
        }
        return list;
    }

    // ===================== SINGLE_CHOICE =====================

    @Test
    void singleChoice_Valid() {
        assertDoesNotThrow(() ->
                invokeValidate(QuestionType.SINGLE_CHOICE, options("A", "B"), null));
    }

    @Test
    void singleChoice_RejectsCorrectAnswer() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SINGLE_CHOICE, options("A", "B"), "wrong"));
        assertTrue(ex.getMessage().contains("must not have correctAnswer"));
    }

    @Test
    void singleChoice_RejectsLessThanTwoOptions() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SINGLE_CHOICE, options("Only"), null));
        assertTrue(ex.getMessage().contains("at least 2 options"));
    }

    @Test
    void singleChoice_RejectsMultipleCorrect() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SINGLE_CHOICE,
                        optionsWithCorrectCount(2, 2), null));
        assertTrue(ex.getMessage().contains("exactly 1 correct answer"));
    }

    @Test
    void singleChoice_RejectsNoCorrect() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SINGLE_CHOICE,
                        optionsWithCorrectCount(2, 0), null));
        assertTrue(ex.getMessage().contains("exactly 1 correct answer"));
    }

    @Test
    void singleChoice_RejectsEmptyOptions() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SINGLE_CHOICE, List.of(), null));
        assertTrue(ex.getMessage().contains("at least 1 option"));
    }

    // ===================== MULTIPLE_CHOICE =====================

    @Test
    void multipleChoice_Valid() {
        assertDoesNotThrow(() ->
                invokeValidate(QuestionType.MULTIPLE_CHOICE, options("A", "B", "C"), null));
    }

    @Test
    void multipleChoice_RejectsCorrectAnswer() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.MULTIPLE_CHOICE, options("A", "B"), "wrong"));
        assertTrue(ex.getMessage().contains("must not have correctAnswer"));
    }

    @Test
    void multipleChoice_RejectsLessThanTwoOptions() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.MULTIPLE_CHOICE, options("Only"), null));
        assertTrue(ex.getMessage().contains("at least 2 options"));
    }

    @Test
    void multipleChoice_RejectsNoCorrect() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.MULTIPLE_CHOICE,
                        optionsWithCorrectCount(2, 0), null));
        assertTrue(ex.getMessage().contains("at least 1 correct answer"));
    }

    @Test
    void multipleChoice_AllowsMultipleCorrect() {
        assertDoesNotThrow(() ->
                invokeValidate(QuestionType.MULTIPLE_CHOICE,
                        optionsWithCorrectCount(3, 2), null));
    }

    // ===================== TRUE_FALSE =====================

    @Test
    void trueFalse_Valid() {
        assertDoesNotThrow(() ->
                invokeValidate(QuestionType.TRUE_FALSE,
                        options("True", "False"), null));
    }

    @Test
    void trueFalse_RejectsCorrectAnswer() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.TRUE_FALSE, options("A", "B"), "wrong"));
        assertTrue(ex.getMessage().contains("must not have correctAnswer"));
    }

    @Test
    void trueFalse_RejectsNotTwoOptions() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.TRUE_FALSE, options("A", "B", "C"), null));
        assertTrue(ex.getMessage().contains("exactly 2 options"));
    }

    @Test
    void trueFalse_RejectsTwoCorrect() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.TRUE_FALSE,
                        optionsWithCorrectCount(2, 2), null));
        assertTrue(ex.getMessage().contains("exactly 1 correct answer"));
    }

    @Test
    void trueFalse_RejectsNoCorrect() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.TRUE_FALSE,
                        optionsWithCorrectCount(2, 0), null));
        assertTrue(ex.getMessage().contains("exactly 1 correct answer"));
    }

    // ===================== SHORT_TEXT =====================

    @Test
    void shortText_Valid() {
        assertDoesNotThrow(() ->
                invokeValidate(QuestionType.SHORT_TEXT, null, "correct answer"));
    }

    @Test
    void shortText_RejectsOptions() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SHORT_TEXT, options("A"), "correct"));
        assertTrue(ex.getMessage().contains("must not have options"));
    }

    @Test
    void shortText_RejectsMissingCorrectAnswer() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SHORT_TEXT, null, null));
        assertTrue(ex.getMessage().contains("must have a correctAnswer"));
    }

    @Test
    void shortText_RejectsBlankCorrectAnswer() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.SHORT_TEXT, null, "   "));
        assertTrue(ex.getMessage().contains("must have a correctAnswer"));
    }

    // ===================== NUMBER =====================

    @Test
    void number_Valid() {
        assertDoesNotThrow(() ->
                invokeValidate(QuestionType.NUMBER, null, "42"));
    }

    @Test
    void number_RejectsOptions() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.NUMBER, options("A"), "42"));
        assertTrue(ex.getMessage().contains("must not have options"));
    }

    @Test
    void number_RejectsMissingCorrectAnswer() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.NUMBER, null, null));
        assertTrue(ex.getMessage().contains("must have a correctAnswer"));
    }

    // ===================== UNSUPPORTED TYPES =====================

    @Test
    void matching_NotSupported() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.MATCHING, null, null));
        assertTrue(ex.getMessage().contains("not supported"));
    }

    @Test
    void ordering_NotSupported() {
        BusinessException ex = assertThrows(BusinessException.class, () ->
                invokeValidate(QuestionType.ORDERING, null, null));
        assertTrue(ex.getMessage().contains("not supported"));
    }

    // ===================== helper =====================

    private void invokeValidate(QuestionType type, List<CreateOptionRequest> options, String correctAnswer) {
        // Access the private static method via reflection to test validation in isolation
        try {
            var method = AdminQuestionService.class.getDeclaredMethod(
                    "validateContent", QuestionType.class, List.class, String.class);
            method.setAccessible(true);
            method.invoke(null, type, options, correctAnswer);
        } catch (java.lang.reflect.InvocationTargetException e) {
            if (e.getCause() instanceof BusinessException be) {
                throw be;
            }
            throw new RuntimeException(e.getCause());
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
