package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessResponse;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.LessonAuthorReadiness;
import ru.ildar.schoolpoint.education.domain.model.LessonReadinessRequirement;
import ru.ildar.schoolpoint.education.domain.service.LessonReadinessEvaluator;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonAuthorReadinessRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonReadinessRepository;

/**
 * Readiness урока: системная готовность (критерий {@code MIN_EXERCISES})
 * и авторское подтверждение (Author Readiness).
 * <p>
 * Два слоя независимы: {@code authorReady} не вычисляется через
 * {@code systemReady}, подтверждение возможно при любом {@code systemReady},
 * автоматический сброс после изменений урока не выполняется, статус публикации
 * ({@code Lesson.status}) не затрагивается.
 * <p>
 * Принимает уже резолвленный {@link Lesson} (draft-aware резолвинг —
 * ответственность вызывающего {@link LessonService}, как у
 * {@link LessonCommandService}). Авторизация структурного скоупа и
 * school-контекста обеспечивается резолвингом + {@code @PreAuthorize}
 * на контроллере.
 * <p>
 * Урок без строк требований/подтверждения читается как
 * {@code minExercises = 0} / {@code authorReady = false} (lazy default,
 * без backfill).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonReadinessService {

    private final EducationLessonReadinessRepository readinessRepository;
    private final EducationLessonAuthorReadinessRepository authorReadinessRepository;
    private final EducationActivityRepository activityRepository;

    public LessonReadinessResponse getReadiness(Lesson lesson) {
        int required = readinessRepository.findByLessonIdAndIsDeletedFalse(lesson.getId())
                .map(LessonReadinessRequirement::getMinExercises)
                .orElse(0);
        long actual = activityRepository.countExercisesByLessonId(lesson.getId());
        LessonReadinessEvaluator.ExercisesProgress progress =
                LessonReadinessEvaluator.evaluateExercises(required, actual);
        boolean authorReady = false;
        Long authorConfirmedBy = null;
        java.time.Instant authorConfirmedAt = null;
        var authorRow = authorReadinessRepository.findByLessonIdAndIsDeletedFalse(lesson.getId());
        if (authorRow.isPresent()) {
            LessonAuthorReadiness author = authorRow.get();
            authorReady = Boolean.TRUE.equals(author.getConfirmed());
            authorConfirmedBy = author.getConfirmedBy();
            authorConfirmedAt = author.getConfirmedAt();
        }
        return new LessonReadinessResponse(
                new LessonReadinessResponse.Requirements(required),
                new LessonReadinessResponse.Progress(
                        new LessonReadinessResponse.ExercisesProgress(
                                progress.required(), progress.actual(), progress.satisfied())),
                LessonReadinessEvaluator.evaluateSystemReady(progress.satisfied()),
                authorReady,
                authorConfirmedBy,
                authorConfirmedAt);
    }

    /**
     * Upsert требований: создать строку при отсутствии, иначе обновить.
     */
    @Transactional
    public LessonReadinessResponse updateRequirements(Lesson lesson, int minExercises, Long userId) {
        LessonReadinessRequirement requirement = readinessRepository
                .findByLessonIdAndIsDeletedFalse(lesson.getId())
                .orElseGet(() -> new LessonReadinessRequirement(lesson, minExercises, userId));
        if (requirement.getId() != null) {
            requirement.changeMinExercises(minExercises, userId);
        }
        readinessRepository.save(requirement);
        return getReadiness(lesson);
    }

    /**
     * Подтверждение готовности автором (идемпотентно по строке:
     * повторное подтверждение обновляет автора/время, новой записи не создаёт).
     */
    @Transactional
    public LessonReadinessResponse confirmAuthorReadiness(Lesson lesson, Long userId) {
        LessonAuthorReadiness author = authorReadinessRepository
                .findByLessonIdAndIsDeletedFalse(lesson.getId())
                .orElseGet(() -> new LessonAuthorReadiness(lesson, userId));
        author.confirm(userId);
        authorReadinessRepository.save(author);
        return getReadiness(lesson);
    }

    /**
     * Снятие подтверждения (метаданные подтверждения очищаются, строка остаётся).
     * <p>
     * Если строки подтверждения нет, создавать её не нужно: отсутствие строки
     * уже означает {@code authorReady = false}. Архивные уроки неизменяемы
     * (проверка через {@code ensureEditable} сохраняется и в этом случае).
     */
    @Transactional
    public LessonReadinessResponse unconfirmAuthorReadiness(Lesson lesson, Long userId) {
        var authorRow = authorReadinessRepository.findByLessonIdAndIsDeletedFalse(lesson.getId());
        if (authorRow.isEmpty()) {
            lesson.ensureEditable();
            return getReadiness(lesson);
        }
        LessonAuthorReadiness author = authorRow.get();
        author.unconfirm(userId);
        authorReadinessRepository.save(author);
        return getReadiness(lesson);
    }
}
