package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Изменение требований готовности урока (PUT readiness).
 * <p>
 * Первая версия: только {@code minExercises} — минимальное количество
 * упражнений урока. Границы дублируют CHECK-constraint миграции V190.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class UpdateLessonReadinessRequest {

    @NotNull(message = "minExercises must not be null")
    @Min(value = 0, message = "minExercises must be >= 0")
    @Max(value = 1000, message = "minExercises must be <= 1000")
    private Integer minExercises;
}
