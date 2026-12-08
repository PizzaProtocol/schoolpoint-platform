package ru.ildar.schoolpoint.assessment.application.validation.expression;

import org.springframework.stereotype.Component;

import java.math.BigInteger;
import java.util.Set;

/**
 * Компонент проверки входного контракта для EXPRESSION v1.
 *
 * <p>Выполняет валидацию {@code correctAnswer} и {@code studentAnswer} до передачи
 * выражений в математический Parser/Evaluator.
 *
 * <p>Правила проверки соответствуют спецификации EXPRESSION v1 (§8.3):
 * <ol>
 *   <li>Проверка эталона ({@code correctAnswer}): отсутствие/пустота, длина > 500,
 *       несоответствие whitelist (канонические §4.1 + legacy §4.3).</li>
 *   <li>Проверка ответа ученика ({@code studentAnswer}): null, пустота/пробелы,
 *       длина > 1000.</li>
 * </ol>
 *
 * <p>Компонент не реализует математический парсинг, вычисления или сравнение
 * значений — эти обязанности относятся к последующим этапам.
 *
 * @see ExpressionValidator
 * @see ExpressionValidationRequest
 * @see ExpressionValidationResult
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
@Component
public class InputContractValidator {

    /**
     * Whitelist допустимых форм эталона (объединение канонических форм §4.1
     * и legacy-числовых форм §4.3).
     *
     * <p>Значения записаны в нормализованном виде для сравнения после
     * валидации формата.
     */
    private static final Set<String> CORRECT_ANSWER_WHITELIST = Set.of(
            "15/10",   // legacy §4.3
            "20/2",    // legacy §4.3
            "1.5",     // legacy §4.3
            "-0.5",    // legacy §4.3
            "5/1",     // legacy §4.3
            "0/5"      // legacy §4.3
    );

    /**
     * Максимальная длина эталона после trim (DTO лимит).
     */
    private static final int MAX_CORRECT_ANSWER_LENGTH = 500;

    /**
     * Максимальная длина ответа ученика после trim (Core parser лимит).
     */
    private static final int MAX_STUDENT_ANSWER_LENGTH = 1000;

    /**
     * Проверяет входной контракт для EXPRESSION v1.
     *
     * @param request запрос с эталонным ответом и ответом ученика
     * @return результат валидации входного контракта, или null, если контракт валиден
     */
    public ExpressionValidationResult validate(ExpressionValidationRequest request) {
        // 1. Проверка эталона (correctAnswer) — приоритет 1
        var referenceValidation = validateCorrectAnswer(request.correctAnswer());
        if (referenceValidation != null) {
            return referenceValidation;
        }

        // 2. Проверка ответа ученика (studentAnswer) — приоритет 2
        var studentValidation = validateStudentAnswer(request.studentAnswer());
        if (studentValidation != null) {
            return studentValidation;
        }

        // Входной контракт валиден — дальнейшая обработка (парсинг, вычисление,
        // сравнение) выполняется в ExpressionValidator implementation
        return null;
    }

    /**
     * Проверяет эталонный ответ (correctAnswer).
     *
     * Порядок проверок соответствует спецификации §8.3:
     * 1. Отсутствие/null/пустота
     * 2. Длина > 500 после trim
     * 3. Несоответствие whitelist (канонические §4.1 + legacy §4.3)
     *
     * @param correctAnswer эталонный ответ
     * @return результат валидации или null, если проверки пройдены
     */
    private ExpressionValidationResult validateCorrectAnswer(String correctAnswer) {
        // 1. Отсутствие, null или пустота/пробелы
        if (correctAnswer == null || correctAnswer.isBlank()) {
            return ExpressionValidationResult.invalidContract(
                    ExpressionContractErrorCode.MISSING_CORRECT_ANSWER,
                    "correctAnswer is missing or blank"
            );
        }

        String trimmed = correctAnswer.trim();

        // 2. Длина после trim > 500
        if (trimmed.length() > MAX_CORRECT_ANSWER_LENGTH) {
            return ExpressionValidationResult.invalidContract(
                    ExpressionContractErrorCode.CORRECT_ANSWER_TOO_LONG,
                    "correctAnswer length exceeds 500 characters after trim"
            );
        }

        // 3. Проверка whitelist (канонические §4.1 + legacy §4.3)
        // Канонические формы (§4.1): целые числа и сокращённые дроби с положительным знаменателем
        // Legacy-числовые формы (§4.3): 15/10, 20/2, 1.5, -0.5, 5/1, 0/5
        if (!CORRECT_ANSWER_WHITELIST.contains(trimmed) && !isCanonicalForm(trimmed)) {
            return ExpressionValidationResult.invalidContract(
                    ExpressionContractErrorCode.INVALID_CANONICAL_FORMAT,
                    "correctAnswer does not match allowed whitelist (canonical or legacy forms)"
            );
        }

        return null;
    }

    /**
     * Проверяет, является ли строка канонической формой §4.1:
     * <ul>
     *   <li>Целое число: {@code 0} или целое число без ведущих нулей.</li>
     *   <li>Дробь: ненулевой числитель и положительный знаменатель,
     *       разделённые символом {@code /}.</li>
     *   <li>Дробь должна быть сокращённой:
     *       {@code gcd(|n|, d) = 1}.</li>
     *   <li>Знаменатель, равный единице, должен быть представлен целым числом.</li>
     *   <li>Ноль должен быть представлен как {@code 0}.</li>
     * </ul>
     */
    private boolean isCanonicalForm(String value) {
        // Целое число: "0" или "-"?[1-9][0-9]*
        if (value.equals("0")) {
            return true;
        }
        if (value.matches("-?[1-9]\\d*")) {
            return true;
        }

        // Дробь: "-"?[1-9][0-9]*/[1-9][0-9]*
        int slashIndex = value.indexOf('/');
        if (slashIndex <= 0 || slashIndex == value.length() - 1) {
            return false;
        }

        String numeratorStr = value.substring(0, slashIndex);
        String denominatorStr = value.substring(slashIndex + 1);

        // Проверка формата числителя: "-"?[1-9][0-9]*
        if (!numeratorStr.matches("-?[1-9]\\d*")) {
            return false;
        }

        // Проверка формата знаменателя: [1-9][0-9]*
        if (!denominatorStr.matches("[1-9]\\d*")) {
            return false;
        }

        // Парсинг в BigInteger для проверки gcd и знака
        try {
            BigInteger numerator = new BigInteger(numeratorStr);
            BigInteger denominator = new BigInteger(denominatorStr);

            // Знаменатель должен быть > 0 (знак в числителе)
            if (denominator.signum() <= 0) {
                return false;
            }

            // gcd(|n|, d) = 1
            BigInteger gcd = numerator.abs().gcd(denominator);
            if (!gcd.equals(BigInteger.ONE)) {
                return false;
            }

            // d=1 должно быть представлено как целое число
            if (denominator.equals(BigInteger.ONE)) {
                return false;
            }

            // Ноль должен быть представлен как "0"
            if (numerator.equals(BigInteger.ZERO)) {
                return false;
            }

            return true;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверяет ответ ученика (studentAnswer).
     *
     * Порядок проверок соответствует спецификации §8.3:
     * 1. null
     * 2. Пустота/пробелы
     * 3. Длина > 1000 после trim
     *
     * @param studentAnswer ответ ученика
     * @return результат валидации или null, если проверки пройдены
     */
    private ExpressionValidationResult validateStudentAnswer(String studentAnswer) {
        // 1. null
        if (studentAnswer == null) {
            return ExpressionValidationResult.invalidContract(
                    ExpressionContractErrorCode.MISSING_STUDENT_ANSWER,
                    "studentAnswer is null"
            );
        }

        // 2. Пустая строка или пробелы
        if (studentAnswer.isBlank()) {
            return ExpressionValidationResult.invalidSyntax(
                    ExpressionStudentErrorCode.EMPTY_ANSWER,
                    "studentAnswer is empty or blank"
            );
        }

        // 3. Длина после trim > 1000
        String trimmed = studentAnswer.trim();
        if (trimmed.length() > MAX_STUDENT_ANSWER_LENGTH) {
            return ExpressionValidationResult.invalidSyntax(
                    ExpressionStudentErrorCode.EXPRESSION_TOO_LONG,
                    "studentAnswer length exceeds 1000 characters after trim"
            );
        }

        return null;
    }
}
