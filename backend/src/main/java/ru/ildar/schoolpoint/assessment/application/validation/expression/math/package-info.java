/**
 * Математический движок EXPRESSION v1.
 *
 * <p>Содержит базовые компоненты точной математической обработки:
 * <ul>
 *   <li>{@link Rational} — точное рациональное число на {@link java.math.BigInteger}</li>
 *   <li>AST — абстрактное синтаксическое дерево для представления выражений</li>
 *   <li>{@link Lexer} — лексический анализатор (токенизация)</li>
 *   <li>{@link Parser} — синтаксический анализатор (построение AST)</li>
 * </ul>
 *
 * <p>Все вычисления выполняются в точной целочисленной арифметике на {@link java.math.BigInteger}.
 * Плавающая точка ({@code double}, {@code float}) не используется.
 *
 * @see <a href="file:../../../../../../../../../../docs/specifications/expression-v1.md">EXPRESSION v1 Specification</a>
 */
package ru.ildar.schoolpoint.assessment.application.validation.expression.math;
