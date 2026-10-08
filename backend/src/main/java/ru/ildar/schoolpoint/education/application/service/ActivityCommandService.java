package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.logging.ActivityOperationLogger;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseReferenceRepository;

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
    private final ExercisePersistencePort exercisePersistencePort;
    private final SchoolContext schoolContext;
    private final ExerciseSnapshotFactory exerciseSnapshotFactory;
    private final ExerciseReferenceRepository exerciseReferenceRepository;

    public Activity update(Activity activity, ActivityUpdateRequest request, Long userId) {
        activityValidationService.validateUpdate(activity, request);

        Long oldExerciseId = activity.getExerciseId();
        Long newExerciseId = request.getExerciseId();

        if (newExerciseId != null && !newExerciseId.equals(oldExerciseId)) {
            validateExerciseForAttachment(newExerciseId);
        }
        if (oldExerciseId != null && !oldExerciseId.equals(newExerciseId)) {
            decrementUsageCountBestEffort(oldExerciseId);
        }
        if (newExerciseId != null && !newExerciseId.equals(oldExerciseId)) {
            exerciseCommandService.incrementUsageCount(newExerciseId);
            createExerciseReference(activity, newExerciseId, userId);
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

        Long oldExerciseId = activity.getExerciseId();
        Long newExerciseId = request.getExerciseId();

        if (request.isExerciseIdPresent()) {
            if (newExerciseId != null && !newExerciseId.equals(oldExerciseId)) {
                validateExerciseForAttachment(newExerciseId);
            }
            if (oldExerciseId != null && !oldExerciseId.equals(newExerciseId)) {
                exerciseCommandService.decrementUsageCount(oldExerciseId);
            }
            if (newExerciseId != null && !newExerciseId.equals(oldExerciseId)) {
                exerciseCommandService.incrementUsageCount(newExerciseId);
                createExerciseReference(activity, newExerciseId, userId);
            }
            activity.setExerciseId(newExerciseId);
        }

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
            decrementUsageCountBestEffort(activity.getExerciseId());
        }

        activity.markDeleted(userId);

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.deleted(saved);
        return saved;
    }

    public int reorder(Lesson lesson, ReorderRequest request, Long userId) {
        return activityReorderService.reorder(lesson, request, userId);
    }

    /**
     * Best-effort usageCount decrement. The counter is a library denormalization;
     * when the source exercise is already soft-deleted (now allowed), there is
     * nothing to decrement — the activity deletion itself must still succeed.
     */
    private void decrementUsageCountBestEffort(Long exerciseId) {
        try {
            exerciseCommandService.decrementUsageCount(exerciseId);
        } catch (NotFoundException ignored) {
        }
    }

    /**
     * Validates that the given exercise can be attached to an Activity.
     * Checks existence, deletion status, and archived status.
     *
     * @throws NotFoundException if exercise is not found or inaccessible
     * @throws BusinessException if exercise is deleted or archived
     */
    private void validateExerciseForAttachment(Long exerciseId) {
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found or inaccessible: " + exerciseId));

        if (exercise.isDeleted()) {
            throw new BusinessException("Exercise is deleted: " + exerciseId);
        }

        if (exercise.getStatus() == ExerciseStatus.ARCHIVED) {
            throw new BusinessException("Cannot attach archived exercise: " + exerciseId);
        }
    }

    /**
     * Creates an immutable ExerciseReference snapshot when an Exercise is attached to an Activity.
     * The snapshot captures the complete exercise state at this moment, ensuring that future
     * library changes (renames, archiving, deletion) have zero effect on the Activity render.
     *
     * <p>The old ExerciseReference (if any) is soft-deleted before creating the new one.
     */
    private void createExerciseReference(Activity activity, Long exerciseId, Long userId) {
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);

        // Soft-delete old reference if it exists
        exerciseReferenceRepository.findActiveByActivityId(activity.getId())
                .ifPresent(oldRef -> oldRef.markDeleted(userId));

        // Load exercise with questions for snapshot
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolIdWithQuestions(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found for snapshot: " + exerciseId));

        // Build and persist snapshot
        ExerciseSnapshotV1 snapshot = exerciseSnapshotFactory.buildSnapshot(exercise);
        String snapshotJson = exerciseSnapshotFactory.serialize(snapshot);

        ExerciseReference reference = new ExerciseReference(
                exerciseId,
                activity.getId(),
                ExerciseSnapshotV1.CURRENT_VERSION,
                snapshotJson,
                userId
        );
        exerciseReferenceRepository.save(reference);
        activity.setExerciseReferenceId(reference.getId());
    }
}
