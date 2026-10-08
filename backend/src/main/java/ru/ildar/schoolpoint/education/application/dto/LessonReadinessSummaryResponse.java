package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Компактная сводка готовности урока для списков.
 *
 * <p>Агрегированное представление полной readiness-модели
 * ({@link LessonReadinessResponse}): только значения, необходимые
 * frontend для отображения нескольких уроков одним list-запросом.
 *
 * <p>Семантика полностью переиспользует существующие источники:
 * <ul>
 *   <li>{@code required} — {@code LessonReadinessRequirement.minExercises},
 *       отсутствие строки читается как {@code 0};</li>
 *   <li>{@code actual} — batch-подсчёт строк Activity с той же семантикой,
 *       что {@code EducationActivityRepository.countExercisesByLessonId}
 *       (не soft-deleted + {@code exerciseId != null OR exerciseReferenceId != null});</li>
 *   <li>{@code systemReady} — {@code actual >= required}
 *       (через {@code LessonReadinessEvaluator}), не хранится в БД;</li>
 *   <li>{@code authorReady} — {@code LessonAuthorReadiness.confirmed},
 *       отсутствие строки читается как {@code false}. Независим от
 *       {@code systemReady}.</li>
 * </ul>
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonReadinessSummaryResponse {

    private Boolean systemReady;
    private Boolean authorReady;
    private Integer required;
    private Integer actual;
}
