/**
 * Внутренний контракт Backend Math Validator для вопросов типа EXPRESSION.
 *
 * <p>Пакет содержит типизированные модели запроса и результата проверки
 * математического ответа, определенные в спецификации EXPRESSION v1
 * ({@code docs/specifications/expression-v1.md}).
 *
 * <p>Основные компоненты:
 * <ul>
 *   <li>{@link ExpressionValidationRequest} — входные данные проверки (эталон + ответ ученика)</li>
 *   <li>{@link ExpressionValidationResult} — типизированный результат проверки</li>
 *   <li>{@link ExpressionValidationStatus} — пять возможных статусов результата</li>
 *   <li>{@link ExpressionStudentErrorCode} — коды ошибок ответа ученика</li>
 *   <li>{@link ExpressionContractErrorCode} — коды ошибок эталона (конфигурации)</li>
 *   <li>{@link ExpressionValidator} — интерфейс валидатора</li>
 * </ul>
 *
 * <p>Ключевые принципы контракта:
 * <ul>
 *   <li>Разделение ошибок эталона ({@code INVALID_CONTRACT}) и ошибок ответа ученика
 *       ({@code INVALID_SYNTAX}, {@code NON_EVALUABLE})</li>
 *   <li>Отсутствие математической логики в контракте</li>
 *   <li>Независимость от конкретной реализации Parser/Evaluator</li>
 *   <li>Диагностическая информация без раскрытия внутренних деталей Math Engine</li>
 *   <li>Неизменяемость моделей (records)</li>
 * </ul>
 *
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
package ru.ildar.schoolpoint.assessment.application.validation.expression;
