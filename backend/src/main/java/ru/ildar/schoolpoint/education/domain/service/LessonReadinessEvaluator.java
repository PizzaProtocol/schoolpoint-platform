package ru.ildar.schoolpoint.education.domain.service;

/**
 * Чистая политика вычисления критерия готовности {@code MIN_EXERCISES}.
 * <p>
 * Без зависимостей Spring/JPA — детерминированная формула:
 * {@code satisfied = actual >= required}.
 * Агрегация верхнего уровня: {@code systemReady = satisfied}
 * (пока единственный обязательный критерий; при добавлении новых критериев
 * здесь появится конъюнкция всех обязательных).
 */
public final class LessonReadinessEvaluator {

    private LessonReadinessEvaluator() {
    }

    public static ExercisesProgress evaluateExercises(int required, long actual) {
        return new ExercisesProgress(required, (int) actual, actual >= required);
    }

    public static boolean evaluateSystemReady(boolean exercisesSatisfied) {
        return exercisesSatisfied;
    }

    public record ExercisesProgress(int required, int actual, boolean satisfied) {
    }
}
