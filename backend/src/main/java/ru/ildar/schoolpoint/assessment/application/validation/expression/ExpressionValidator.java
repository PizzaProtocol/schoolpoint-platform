package ru.ildar.schoolpoint.assessment.application.validation.expression;

/**
 * Интерфейс валидатора математических ответов типа EXPRESSION.
 *
 * <p>Определяет контракт проверки без привязки к конкретной реализации
 * парсера или математического движка.
 *
 * <p>Правила проверки соответствуют спецификации EXPRESSION v1:
 * <ol>
 *   <li>Проверить наличие эталона и его соответствие whitelist допустимых форм
 *       (канонические §4.1 + legacy-числовые §4.3). Ошибки → {@link ExpressionValidationStatus#INVALID_CONTRACT}.</li>
 *   <li>Проверить наличие {@code studentAnswer} в запросе.
 *       Отсутствие поля ({@code null}) → {@link ExpressionValidationStatus#INVALID_CONTRACT}.</li>
 *   <li>Разобрать ответ ученика по грамматике L_v1 (§4.2).
 *       Ошибки разбора, включая пустую строку/пробелы (код {@link ExpressionStudentErrorCode#EMPTY_ANSWER})
 *       → {@link ExpressionValidationStatus#INVALID_SYNTAX}.</li>
 *   <li>Вычислить точные рациональные значения эталона и ответа ученика.
 *       Ошибки вычисления (деление на ноль) → {@link ExpressionValidationStatus#NON_EVALUABLE}.</li>
 *   <li>Сравнить значения перекрёстным умножением. Неэквивалентные → {@link ExpressionValidationStatus#NOT_VERIFIED}.</li>
 *   <li>Эквивалентные → {@link ExpressionValidationStatus#VERIFIED}.</li>
 * </ol>
 *
 * <p>Контракт:
 * <ul>
 *   <li>Никогда не использует строковое сравнение для определения эквивалентности.</li>
 *   <li>Не использует float/double для результата вычислений.</li>
 *   <li>Отвергает неподдерживаемые конструкции и деление на ноль.</li>
 *   <li>Сохраняет совместимость с {@code correctAnswer} как строкой.</li>
 *   <li>Не изменяет authoring-контракты.</li>
 * </ul>
 *
 * <p>Категория результата при превышении открытых resource limits (максимальная длина ответа
 * ученика, глубина AST, вычислительная нагрузка) не закреплена в контракте и требует
 * отдельного решения PO (см. §8.1, §9 спецификации).
 *
 * @see ExpressionValidationRequest
 * @see ExpressionValidationResult
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
public interface ExpressionValidator {

    /**
     * Проверяет ответ ученика против эталона.
     *
     * @param request запрос с эталонным ответом и ответом ученика
     * @return результат проверки с типизированным статусом
     * @throws NullPointerException если request is null
     */
    ExpressionValidationResult validate(ExpressionValidationRequest request);
}
