package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ContentDifficulty;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;

/**
 * Командный конвейер {@link Activity}: валидация → мутация → персистентность → лог.
 * <p>
 * Единственный компонент, который видит все детали выполнения команд:
 * {@link ActivityValidationService}, {@link ActivityFactory},
 * {@link ActivityPersistenceService} и {@link ActivityReorderService}.
 * Оркестрационный слой ({@link ActivityService}) зависит только от этого класса.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ActivityCommandService {

    private final ActivityValidationService activityValidationService;
    private final ActivityFactory activityFactory;
    private final ActivityPersistenceService activityPersistenceService;
    private final ActivityReorderService activityReorderService;
    private final ActivityOperationLogger activityOperationLogger;
    private final ExerciseCommandService exerciseCommandService;

    public Activity update(Activity activity, ActivityUpdateRequest request, Long userId) {
        activityValidationService.validateUpdate(activity, request);

        Long oldExerciseId = activity.getExerciseId();
        Long newExerciseId = request.getExerciseId();

        if (oldExerciseId != null && !oldExerciseId.equals(newExerciseId)) {
            exerciseCommandService.decrementUsageCount(oldExerciseId);
        }
        if (newExerciseId != null && !newExerciseId.equals(oldExerciseId)) {
            exerciseCommandService.incrementUsageCount(newExerciseId);
        }

        activity.update(
            request.getTitle(),
            request.getDescription(),
            activityFactory.parseActivityType(request.getActivityType()),
            request.getSortOrder(),
            userId
        );

        activity.setQuizId(request.getQuizId());
        activity.setMediaId(request.getMediaId());
        activity.setExerciseId(newExerciseId);

        if (request.getDifficulty() != null) {
            activity.setDifficulty(activityFactory.parseDifficulty(request.getDifficulty()));
        }
        if (request.getBasePoints() != null) {
            activity.setBasePoints(request.getBasePoints());
        }

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.updated(saved);
        return saved;
    }

    /**
     * Частичное сохранение nullable-полей Activity (PATCH):
     * присутствующие поля применяются, отсутствующие сохраняют текущее значение.
     * <p>
     * Presence-семантика:
     * <ul>
     *   <li>field absent → {@code present=false} → оставить как есть</li>
     *   <li>field present + value → установить значение</li>
     *   <li>field present + null → очистить (set null)</li>
     * </ul>
     */
    public Activity patch(Activity activity, ActivityPatchRequest request, Long userId) {
        activityValidationService.validatePatch(request);

        ContentDifficulty difficulty = activity.getDifficulty();
        if (request.isDifficultyPresent()) {
            difficulty = request.getDifficulty() != null
                    ? activityFactory.parseDifficulty(request.getDifficulty())
                    : null;
        }

        Integer basePoints = activity.getBasePoints();
        if (request.isBasePointsPresent()) {
            basePoints = request.getBasePoints();
        }

        activity.updatePartial(difficulty, basePoints, userId);

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.updated(saved);
        return saved;
    }

    public Activity delete(Activity activity, Long userId) {
        if (activity.getExerciseId() != null) {
            exerciseCommandService.decrementUsageCount(activity.getExerciseId());
        }

        activity.markDeleted(userId);

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.deleted(saved);
        return saved;
    }

    public int reorder(Lesson lesson, ReorderRequest request, Long userId) {
        return activityReorderService.reorder(lesson, request, userId);
    }
}
