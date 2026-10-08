package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.time.Instant;
import java.util.Objects;

/**
 * Авторское подтверждение готовности урока (Author Readiness).
 * <p>
 * Отдельная 1:1-модель состояния конкретного урока, независимая от
 * автоматической системной готовности ({@code MIN_EXERCISES} в
 * {@link LessonReadinessRequirement}) и от публикационного статуса
 * ({@link LessonStatus}).
 * <p>
 * Семантика:
 * <ul>
 *   <li>отсутствие строки = {@code confirmed = false} (lazy default);</li>
 *   <li>confirm: {@code confirmed = true}, автор и время — текущий пользователь;</li>
 *   <li>unconfirm: {@code confirmed = false}, автор и время очищаются
 *       (история в этой фазе не ведётся);</li>
 *   <li>автоматический сброс после изменений урока НЕ выполняется;</li>
 *   <li>архивные уроки неизменяемы (через {@link Lesson#ensureEditable}).</li>
 * </ul>
 */
@Entity
@Table(name = "lesson_author_readiness")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LessonAuthorReadiness extends ContentBaseEntity {

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Column(name = "confirmed", nullable = false)
    private Boolean confirmed = false;

    @Column(name = "confirmed_by")
    private Long confirmedBy;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    public LessonAuthorReadiness(Lesson lesson, Long createdBy) {
        this.lesson = lesson;
        this.confirmed = false;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    /**
     * Подтверждение готовности текущим пользователем (идемпотентно по строке:
     * повторное подтверждение обновляет автора/время, новой записи не создаёт).
     */
    public void confirm(Long userId) {
        lesson.ensureEditable();
        this.confirmed = true;
        this.confirmedBy = Objects.requireNonNull(userId, "userId must not be null");
        this.confirmedAt = Instant.now();
        this.updatedBy = userId;
    }

    /**
     * Снятие подтверждения (метаданные подтверждения очищаются).
     */
    public void unconfirm(Long userId) {
        lesson.ensureEditable();
        this.confirmed = false;
        this.confirmedBy = null;
        this.confirmedAt = null;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }
}
