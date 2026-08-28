package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.code.ActivityCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ActivityType;
import ru.ildar.schoolpoint.education.domain.model.ContentDifficulty;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

/**
 * Фабрика создания новой {@link Activity}.
 * <p>
 * {@code code} генерируется автоматически из sequence {@code activity_code_seq}
 * в формате {@code ACT-000001}. Поле не передаётся клиентом.
 */
@Service
@RequiredArgsConstructor
public class ActivityFactory {

    private final ActivityCodeGenerator activityCodeGenerator;

    public Activity create(Lesson lesson, ActivityCreateRequest request, Long userId) {
        String code = activityCodeGenerator.generate();

        Activity activity = new Activity(
                lesson,
                code,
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
        if (request.getExerciseId() != null) {
            activity.setExerciseId(request.getExerciseId());
        }
        if (request.getDifficulty() != null) {
            activity.setDifficulty(parseDifficulty(request.getDifficulty()));
        }
        if (request.getBasePoints() != null) {
            activity.setBasePoints(request.getBasePoints());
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

    /**
     * Преобразует строковое представление сложности в доменный enum.
     *
     * @throws BusinessException если значение не является допустимым уровнем сложности
     */
    public ContentDifficulty parseDifficulty(String difficulty) {
        try {
            return ContentDifficulty.valueOf(difficulty);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new BusinessException("Unknown difficulty: " + difficulty);
        }
    }
}