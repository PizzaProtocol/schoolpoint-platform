package ru.ildar.schoolpoint.assessment.domain;

/**
 * Статус проверки ответа на конкретное поле ввода.
 *
 * <ul>
 *   <li>{@code CORRECT} — ответ студента совпадает с эталонным.</li>
 *   <li>{@code INCORRECT} — ответ студента не совпадает.</li>
 *   <li>{@code HIDDEN} — режим DEFERRED; результат скрыт от студента.</li>
 *   <li>{@code NOT_EVALUATED} — режим NO_EVALUATION; проверка не проводилась.</li>
 *   <li>{@code INVALID_SYNTAX} — ответ не разобран парсером.</li>
 *   <li>{@code NON_EVALUABLE} — ответ разобран, но не может быть вычислен.</li>
 * </ul>
 */
public enum InputEvaluationStatus {
    CORRECT,
    INCORRECT,
    HIDDEN,
    NOT_EVALUATED,
    INVALID_SYNTAX,
    NON_EVALUABLE
}
