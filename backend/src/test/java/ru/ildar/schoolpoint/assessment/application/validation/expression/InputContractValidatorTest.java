package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Тесты {@link InputContractValidator} для EXPRESSION v1.
 *
 * <p>Покрывает:
 * <ul>
 *   <li>Обязательность входных параметров</li>
 *   <li>Пустые и пробельные значения</li>
 *   <li>Ограничения длины эталона и ответа ученика</li>
 *   <li>Классификацию ошибок эталона как {@code INVALID_CONTRACT}</li>
 *   <li>Классификацию синтаксических ошибок ответа как {@code INVALID_SYNTAX}</li>
 *   <li>Whitelist допустимых форм эталона (канонические §4.1 + legacy §4.3)</li>
 *   <li>Точное соответствие таблице классификации ошибок из спецификации</li>
 * </ul>
 */
class InputContractValidatorTest {

    private final InputContractValidator validator = new InputContractValidator();

    // ==================== Валидация эталона (correctAnswer) ====================

    @Test
    void validate_missingCorrectAnswer_returnsInvalidContract() {
        ExpressionValidationRequest request = new ExpressionValidationRequest(null, "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_CORRECT_ANSWER, result.contractErrorCode());
    }

    @Test
    void validate_blankCorrectAnswer_returnsInvalidContract() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("", "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_CORRECT_ANSWER, result.contractErrorCode());
    }

    @Test
    void validate_whitespaceOnlyCorrectAnswer_returnsInvalidContract() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("   ", "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_CORRECT_ANSWER, result.contractErrorCode());
    }

    @Test
    void validate_correctAnswerTooLong_returnsInvalidContract() {
        String longAnswer = "1".repeat(501);
        ExpressionValidationRequest request = new ExpressionValidationRequest(longAnswer, "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG, result.contractErrorCode());
    }

    @Test
    void validate_correctAnswerAtMaxLength_succeeds() {
        String maxAnswer = "1".repeat(500);
        ExpressionValidationRequest request = new ExpressionValidationRequest(maxAnswer, "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNull(result); // valid, further processing needed
    }

    @ParameterizedTest
    @MethodSource("canonicalForms")
    void validate_canonicalCorrectAnswer_succeeds(String canonical) {
        ExpressionValidationRequest request = new ExpressionValidationRequest(canonical, "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNull(result, "Canonical form should be valid: " + canonical);
    }

    static Stream<Arguments> canonicalForms() {
        return Stream.of(
                Arguments.of("0"),
                Arguments.of("42"),
                Arguments.of("-7"),
                Arguments.of("3/2"),
                Arguments.of("-1/2"),
                Arguments.of("21/2"),
                Arguments.of("1/3"),
                Arguments.of("999999/1000000")
        );
    }

    @ParameterizedTest
    @MethodSource("legacyForms")
    void validate_legacyCorrectAnswer_succeeds(String legacy) {
        ExpressionValidationRequest request = new ExpressionValidationRequest(legacy, "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNull(result, "Legacy form should be valid: " + legacy);
    }

    static Stream<Arguments> legacyForms() {
        return Stream.of(
                Arguments.of("15/10"),
                Arguments.of("20/2"),
                Arguments.of("1.5"),
                Arguments.of("-0.5"),
                Arguments.of("5/1"),
                Arguments.of("0/5")
        );
    }

    @ParameterizedTest
    @MethodSource("invalidCorrectAnswerForms")
    void validate_invalidCorrectAnswer_returnsInvalidContract(String invalid) {
        ExpressionValidationRequest request = new ExpressionValidationRequest(invalid, "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT, result.contractErrorCode());
    }

    static Stream<Arguments> invalidCorrectAnswerForms() {
        return Stream.of(
                // Не канонические, не legacy
                Arguments.of("1/2 + 3"),           // выражение
                Arguments.of("x"),                  // переменная
                Arguments.of("1^2"),                // степень
                Arguments.of("1 1/2"),              // смешанное число
                Arguments.of("1/0"),                // нулевой знаменатель
                Arguments.of("-1/-2"),              // отрицательный знаменатель после нормализации (не в whitelist)
                Arguments.of("01/2"),               // ведущий ноль (не в whitelist)
                Arguments.of("3.14"),               // не в legacy
                Arguments.of("-1.5"),               // не в legacy
                Arguments.of("1/2/3")               // выражение
        );
    }

    // ==================== Валидация ответа ученика (studentAnswer) ====================

    @Test
    void validate_nullStudentAnswer_returnsInvalidContract() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", null);
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.MISSING_STUDENT_ANSWER, result.contractErrorCode());
    }

    @Test
    void validate_blankStudentAnswer_returnsInvalidSyntax() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", "");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status());
        assertEquals(ExpressionStudentErrorCode.EMPTY_ANSWER, result.studentErrorCode());
    }

    @Test
    void validate_whitespaceOnlyStudentAnswer_returnsInvalidSyntax() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", "   ");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status());
        assertEquals(ExpressionStudentErrorCode.EMPTY_ANSWER, result.studentErrorCode());
    }

    @Test
    void validate_studentAnswerTooLong_returnsInvalidSyntax() {
        String longAnswer = "1".repeat(1001);
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", longAnswer);
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_SYNTAX, result.status());
        assertEquals(ExpressionStudentErrorCode.EXPRESSION_TOO_LONG, result.studentErrorCode());
    }

    @Test
    void validate_studentAnswerAtMaxLength_succeeds() {
        String maxAnswer = "1".repeat(1000);
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", maxAnswer);
        ExpressionValidationResult result = validator.validate(request);

        assertNull(result); // valid, further processing needed
    }

    // ==================== Приоритет проверок ====================

    @Test
    void validate_bothInvalid_correctAnswerCheckedFirst() {
        // correctAnswer too long AND studentAnswer blank
        // correctAnswer check has priority
        String longCorrect = "1".repeat(501);
        ExpressionValidationRequest request = new ExpressionValidationRequest(longCorrect, "");
        ExpressionValidationResult result = validator.validate(request);

        assertNotNull(result);
        assertEquals(ExpressionValidationStatus.INVALID_CONTRACT, result.status());
        assertEquals(ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG, result.contractErrorCode());
    }

    @Test
    void validate_validContract_returnsNull() {
        ExpressionValidationRequest request = new ExpressionValidationRequest("3/2", "1/2");
        ExpressionValidationResult result = validator.validate(request);

        assertNull(result);
    }
}
