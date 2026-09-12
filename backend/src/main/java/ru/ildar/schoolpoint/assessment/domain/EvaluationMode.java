package ru.ildar.schoolpoint.assessment.domain;

/**
 * Режим проверки ответа для INPUT/FILL_GAPS полей.
 *
 * <ul>
 *   <li>{@code IMMEDIATE} — оценивается при отправке; студент видит результат сразу.</li>
 *   <li>{@code DEFERRED} — оценивается при отправке, результат сохраняется в попытке,
 *       но скрыт от студента до завершения/проверки задания.</li>
 *   <li>{@code NO_EVALUATION} — ответ записывается без оценки; баллы = 0.</li>
 * </ul>
 */
public enum EvaluationMode {
    IMMEDIATE,
    DEFERRED,
    NO_EVALUATION
}
