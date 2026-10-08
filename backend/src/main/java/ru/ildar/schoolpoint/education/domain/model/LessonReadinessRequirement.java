package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

/**
 * Требования готовности урока (Lesson Readiness Requirements).
 * <p>
 * Отдельная 1:1-модель настроек конкретного урока: первый критерий —
 * {@code minExercises} (минимальное количество упражнений).
 * <p>
 * Source of truth:
 * <ul>
 *   <li>requirements ({@code minExercises}) — персистентность (эта сущность);</li>
 *   <li>фактическое количество упражнений — вычисляется из
 *       {@code Activity.exerciseId / Activity.exerciseReferenceId} и НЕ хранится;</li>
 *   <li>{@code satisfied} / {@code systemReady} — вычисляемые значения, НЕ хранятся.</li>
 * </ul>
 * <p>
 * Отсутствие строки для урока эквивалентно {@code minExercises = 0}
 * (требование тривиально выполнено). Жизненный цикл привязан к уроку
 * (FK {@code ON DELETE CASCADE}).
 * <p>
 * Модель расширяется новыми колонками для следующих критериев готовности
 * без изменения фундамента (без полей в {@link Lesson}).
 */
@Entity
@Table(name = "lesson_readiness_requirement")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LessonReadinessRequirement extends ContentBaseEntity {

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false, unique = true)
    private Lesson lesson;

    @Column(name = "min_exercises", nullable = false)
    private Integer minExercises = 0;

    public LessonReadinessRequirement(Lesson lesson, Integer minExercises, Long createdBy) {
        this.lesson = lesson;
        this.minExercises = minExercises;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    /**
     * Изменяет порог {@code minExercises}.
     * <p>
     * Архивные уроки неизменяемы — консистентно с {@link Lesson#update}.
     */
    public void changeMinExercises(Integer minExercises, Long updatedBy) {
        lesson.ensureEditable();
        this.minExercises = minExercises;
        this.updatedBy = updatedBy;
    }
}
