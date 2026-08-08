package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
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
public class ActivityCommandService {

    private final ActivityValidationService activityValidationService;
    private final ActivityFactory activityFactory;
    private final ActivityPersistenceService activityPersistenceService;
    private final ActivityReorderService activityReorderService;
    private final ActivityOperationLogger activityOperationLogger;

    public Activity create(Lesson lesson, ActivityCreateRequest request, Long userId) {
        activityValidationService.validateCreate(lesson, request);

        Activity activity = activityFactory.create(lesson, request, userId);

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.created(saved);
        return saved;
    }

    public Activity update(Activity activity, ActivityUpdateRequest request, Long userId) {
        activityValidationService.validateUpdate(activity, request);

        activity.update(
            request.getTitle(),
            request.getDescription(),
            activityFactory.parseActivityType(request.getActivityType()),
            request.getSortOrder(),
            userId
        );

        if (request.getQuizId() != null) {
            activity.setQuizId(request.getQuizId());
        }
        if (request.getMediaId() != null) {
            activity.setMediaId(request.getMediaId());
        }

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.updated(saved);
        return saved;
    }

    public Activity delete(Activity activity, Long userId) {
        activity.markDeleted(userId);

        Activity saved = activityPersistenceService.save(activity);
        activityOperationLogger.deleted(saved);
        return saved;
    }

    public int reorder(Lesson lesson, ReorderRequest request, Long userId) {
        return activityReorderService.reorder(lesson, request, userId);
    }
}