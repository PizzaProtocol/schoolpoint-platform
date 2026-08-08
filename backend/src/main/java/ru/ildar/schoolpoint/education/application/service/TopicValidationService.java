package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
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