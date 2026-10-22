package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * Состояние готовности урока.
 * <p>
 * Системная готовность вычисляется из требований и фактического прогресса.
 * Подтверждение автора хранится отдельно и отражает явно установленное
 * состояние Author Readiness.
 * <p>
 * Ни {@code actual}, ни {@code systemReady} не персистятся:
 * {@code actual} — количество блоков {@code QUESTION_REFERENCE} в содержимом
 * активного черновика документа урока (отсутствие черновика = 0),
 * {@code satisfied = actual >= required},
 * {@code systemReady = все обязательные критерии выполнены}
 * (в текущей версии — только {@code MIN_EXERCISES}).
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class LessonReadinessResponse {

    private Requirements requirements;
    private Progress progress;
    private boolean systemReady;

    /**
     * Явное подтверждение автора (Author Readiness).
     * <p>
     * Независимо от {@code systemReady}: допустимы любые комбинации.
     * Отсутствие строки подтверждения читается как {@code false / null / null}.
     */
    private boolean authorReady;
    private Long authorConfirmedBy;
    private Instant authorConfirmedAt;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Requirements {
        private int minExercises;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Progress {
        private ExercisesProgress exercises;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExercisesProgress {
        private int required;
        private int actual;
        private boolean satisfied;
    }
}
