package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.TopicPatchRequest;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

/**
 * Бизнес-правила агрегата {@link Topic}.
 *
 * <p>Инкапсулирует проверки-инварианты (uniqueness sortOrder, отсутствие
 * активных уроков при удалении). Командные сервисы не знают деталей проверок.
 */
@Service
@RequiredArgsConstructor
public class TopicValidationService {

    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;

    /**
     * Проверяет уникальность {@code sortOrder} в рамках ProgramGradeSubject.
     * <p>
     * Когда {@code excludeTopicId} не null (сценарий update), проверка исключает
     * обновляемую тему, чтобы не конфликтовать с её собственным sortOrder.
     */
    public void validateSortOrder(Long subjectId, Integer sortOrder, Long excludeTopicId) {
        if (excludeTopicId == null) {
            if (topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIsDeletedFalse(subjectId, sortOrder)) {
                throw new BusinessException("Topic with sort order already exists in this subject: " + sortOrder);
            }
        } else {
            if (topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(subjectId, sortOrder, excludeTopicId)) {
                throw new BusinessException("Topic with sort order already exists in this subject: " + sortOrder);
            }
        }
    }

    /**
     * Валидация частичного обновления темы (PATCH, presence-семантика).
     * <p>
     * Проверяются только присутствующие в теле поля; отсутствующие не трогаются.
     * {@code null} допустим только для nullable-полей ({@code description},
     * {@code estimatedHours}, {@code targetLessonsCount}) и означает очистку.
     * Вызывается после проверки прав и существования темы.
     */
    public void validatePatch(TopicPatchRequest request) {
        if (request.isTitlePresent()) {
            String title = request.getTitle();
            if (title == null || title.isBlank()) {
                throw new BusinessException("Title must not be blank");
            }
            if (title.length() > 255) {
                throw new BusinessException("Title must not exceed 255 characters");
            }
        }
        if (request.isSortOrderPresent()) {
            Integer sortOrder = request.getSortOrder();
            if (sortOrder == null) {
                throw new BusinessException("Sort order must not be null");
            }
            if (sortOrder < 0) {
                throw new BusinessException("Sort order must be zero or positive");
            }
        }
        if (request.isEstimatedHoursPresent()
                && request.getEstimatedHours() != null
                && request.getEstimatedHours() < 0) {
            throw new BusinessException("Estimated hours must be zero or positive");
        }
        if (request.isTargetLessonsCountPresent()
                && request.getTargetLessonsCount() != null
                && (request.getTargetLessonsCount() < 1 || request.getTargetLessonsCount() > 50)) {
            throw new BusinessException("Target lessons count must be between 1 and 50");
        }
    }

    /**
     * Проверяет, что тему можно удалить (отсутствуют активные уроки).
     */
    public void validateDeletable(Topic topic) {
        if (lessonRepository.existsByTopicIdAndIsDeletedFalse(topic.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "Topic", "Lesson",
                    "Cannot delete topic: it has active lessons. Delete them first.");
        }
    }
}