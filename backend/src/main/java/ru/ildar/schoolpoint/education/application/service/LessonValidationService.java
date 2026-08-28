package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.LessonPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationHomeworkRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

/**
 * Бизнес-правила агрегата {@link Lesson}.
 *
 * <p>Инкапсулирует проверки-инварианты (уникальность code при move,
 * отсутствие активных activity при удалении, валидацию PATCH-семантики).
 * Командные сервисы не знают деталей проверок.
 */
@Service
@RequiredArgsConstructor
public class LessonValidationService {

    private static final int TITLE_MAX_LENGTH = 255;

    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;
    private final EducationHomeworkRepository homeworkRepository;

    /**
     * Проверка Draft-first создания: структурных требований нет —
     * title/description/duration могут отсутствовать. Активность структуры
     * проверяется на уровне {@code EditableStructureService.resolveTopic}.
     */
    public void validateCreate(Topic topic) {
        // no-op: минимальный атомарный draft не имеет инвариантов создания
    }

    /**
     * Проверка полно-заменяющего PUT: {@code title} обязателен (bean validation),
     * {@code code}/{@code sortOrder} не обновляемы данным запросом.
     */
    public void validateUpdate(Lesson lesson, LessonUpdateRequest request) {
        // invariants — на уровне bean validation (@NotBlank на title)
    }

    /**
     * PATCH-семантика (presence определяется в {@link LessonPatchRequest}):
     * <ul>
     *   <li>title: absent → не трогаем; {@code null} → очистить; blank → ошибка;</li>
     *   <li>description: absent → не трогаем; {@code null} → очистить;</li>
     *   <li>estimatedMinutes: absent → не трогаем; {@code null} → очистить;
     *       отрицательное значение → ошибка.</li>
     * </ul>
     */
    public void validatePatch(Lesson lesson, LessonPatchRequest request) {
        if (request.isTitlePresent() && request.getTitle() != null) {
            if (request.getTitle().isBlank()) {
                throw new BusinessException("Lesson title must not be blank");
            }
            if (request.getTitle().length() > TITLE_MAX_LENGTH) {
                throw new BusinessException("Lesson title must not exceed " + TITLE_MAX_LENGTH + " characters");
            }
        }
        if (request.isEstimatedMinutesPresent()
                && request.getEstimatedMinutes() != null
                && request.getEstimatedMinutes() <= 0) {
            throw new BusinessException("Estimated minutes must be positive");
        }
    }

    /**
     * Проверяет, что code урока уникален в рамках нового Topic
     * (исключая сам перемещаемый урок).
     */
    public void validateMove(Lesson lesson, Topic newTopic) {
        validateCodeUniqueness(newTopic.getId(), lesson.getCode(), lesson.getId());
    }

    /**
     * Проверяет, что урок можно удалить (отсутствуют активные activity и homework).
     */
    public void validateDelete(Lesson lesson) {
        if (activityRepository.existsByLessonIdAndIsDeletedFalse(lesson.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "Lesson", "Activity",
                    "Cannot delete lesson: it has active activities. Delete them first.");
        }
        if (homeworkRepository.existsByLessonIdAndIsDeletedFalse(lesson.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "Lesson", "Homework",
                    "Cannot delete lesson: it has active homework. Delete it first.");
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
