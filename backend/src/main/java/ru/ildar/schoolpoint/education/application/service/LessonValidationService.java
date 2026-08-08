package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.LessonCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

/**
 * Бизнес-правила агрегата {@link Lesson}.
 *
 * <p>Инкапсулирует проверки-инварианты (uniqueness code, отсутствие активных
 * activity при удалении). Командные сервисы не знают деталей проверок.
 */
@Service
@RequiredArgsConstructor
public class LessonValidationService {

    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;

    /**
     * Проверяет, что code нового урока уникален в рамках Topic.
     */
    public void validateCreate(Topic topic, LessonCreateRequest request) {
        validateCodeUniqueness(topic.getId(), request.getCode(), null);
    }

    /**
     * Проверяет, что обновляемый code уникален в рамках Topic
     * (исключая сам обновляемый урок).
     */
    public void validateUpdate(Lesson lesson, LessonUpdateRequest request) {
        validateCodeUniqueness(lesson.getTopic().getId(), request.getCode(), lesson.getId());
    }

    /**
     * Проверяет, что code урока уникален в рамках нового Topic
     * (исключая сам перемещаемый урок).
     */
    public void validateMove(Lesson lesson, Topic newTopic) {
        validateCodeUniqueness(newTopic.getId(), lesson.getCode(), lesson.getId());
    }

    /**
     * Проверяет, что урок можно удалить (отсутствуют активные activity).
     */
    public void validateDelete(Lesson lesson) {
        if (activityRepository.existsByLessonIdAndIsDeletedFalse(lesson.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "Lesson", "Activity",
                    "Cannot delete lesson: it has active activities. Delete them first.");
        }
    }

    private void validateCodeUniqueness(Long topicId, String code, Long excludeId) {
        boolean exists = (excludeId == null)
            ? lessonRepository.existsByTopicIdAndCodeAndIsDeletedFalse(topicId, code)
            : lessonRepository.existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(topicId, code, excludeId);

        if (exists) {
            throw new BusinessException("Lesson with code already exists in topic: " + code);
        }
    }
}