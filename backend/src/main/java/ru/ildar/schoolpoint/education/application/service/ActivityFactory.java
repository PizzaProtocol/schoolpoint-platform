package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ActivityType;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

/**
 * Фабрика создания новой {@link Activity}.
 */
@Service
@RequiredArgsConstructor
public class ActivityFactory {

    public Activity create(Lesson lesson, ActivityCreateRequest request, Long userId) {
        Activity activity = new Activity(
                lesson,
                request.getCode(),
                request.getTitle(),
                request.getDescription(),
                parseActivityType(request.getActivityType()),
                request.getSortOrder(),
                userId
        );

        if (request.getQuizId() != null) {
            activity.setQuizId(request.getQuizId());
        }
        if (request.getMediaId() != null) {
            activity.setMediaId(request.getMediaId());
        }
        return activity;
    }

    /**
     * Преобразует строковое представление типа активности в доменный enum.
     *
     * @throws BusinessException если значение не является допустимым типом
     */
    public ActivityType parseActivityType(String activityType) {
        try {
            return ActivityType.valueOf(activityType);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new BusinessException("Unknown activity type: " + activityType);
        }
    }
}