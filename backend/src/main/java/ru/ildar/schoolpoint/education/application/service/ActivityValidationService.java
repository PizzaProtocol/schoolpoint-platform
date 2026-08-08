package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

/**
 * Бизнес-правила агрегата {@link Activity}.
 *
 * <p>Инкапсулирует проверки-инварианты (uniqueness code). Командные сервисы
 * не знают деталей проверок.
 */
@Service
@RequiredArgsConstructor
public class ActivityValidationService {

    private final EducationActivityRepository activityRepository;

    /**
     * Проверяет, что code новой активности уникален в рамках Lesson.
     */
    public void validateCreate(Lesson lesson, ActivityCreateRequest request) {
        validateCodeUniqueness(lesson.getId(), request.getCode(), null);
    }

    /**
     * Проверяет, что code активности уникален в рамках Lesson
     * (исключая саму обновляемую активность).
     */
    public void validateUpdate(Activity activity, ActivityUpdateRequest request) {
        validateCodeUniqueness(activity.getLesson().getId(), activity.getCode(), activity.getId());
    }

    private void validateCodeUniqueness(Long lessonId, String code, Long excludeId) {
        boolean exists = (excludeId == null)
            ? activityRepository.existsByLessonIdAndCodeAndIsDeletedFalse(lessonId, code)
            : activityRepository.existsByLessonIdAndCodeAndIdNotAndIsDeletedFalse(lessonId, code, excludeId);

        if (exists) {
            throw new BusinessException("Activity with code already exists in lesson: " + code);
        }
    }
}