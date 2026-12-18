package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.logging.TopicOperationLogger;

/**
 * Командный конвейер {@link Topic}: валидация → мутация → персистентность → лог.
 * <p>
 * Единственный компонент, который видит все детали выполнения команд:
 * {@link TopicFactory}, {@link TopicValidationService}, {@link TopicDuplicateService},
 * {@link TopicPublicationService}, {@link TopicReorderService} и
 * {@link TopicPersistenceService}. Оркестрационный слой ({@link TopicService})
 * зависит только от этого класса.
 */
@Service
@RequiredArgsConstructor
public class TopicCommandService {

    private final TopicFactory topicFactory;
    private final TopicValidationService topicValidationService;
    private final TopicDuplicateService topicDuplicateService;
    private final TopicPublicationService topicPublicationService;
    private final TopicReorderService topicReorderService;
    private final TopicPersistenceService topicPersistenceService;
    private final TopicOperationLogger topicOperationLogger;

    public Topic create(ProgramGradeSubject subject, TopicCreateRequest request, Long userId) {
        topicValidationService.validateSortOrder(subject.getId(), request.getSortOrder(), null);
        Topic topic = topicFactory.create(subject, request, userId);
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.created(saved, subject);
        return saved;
    }

    public Topic update(Topic topic, TopicUpdateRequest request, Long userId) {
        topicValidationService.validateSortOrder(
                topic.getProgramGradeSubject().getId(), request.getSortOrder(), topic.getId());
        // PUT — full replacement: отсутствие targetLessonsCount в JSON уже
        // десериализовано как null, что сбрасывает override в БД (NULL).
        topic.update(
                request.getTitle(),
                request.getDescription(),
                request.getSortOrder(),
                request.getEstimatedHours(),
                request.getTargetLessonsCount(),
                userId
        );
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.updated(saved);
        return saved;
    }

    public Topic patch(Topic topic, TopicPatchRequest request, Long userId) {
        topicValidationService.validatePatch(request);
        if (request.isSortOrderPresent()) {
            topicValidationService.validateSortOrder(
                    topic.getProgramGradeSubject().getId(), request.getSortOrder(), topic.getId());
        }
        topic.patch(
                request.getTitle(), request.isTitlePresent(),
                request.getDescription(), request.isDescriptionPresent(),
                request.getSortOrder(), request.isSortOrderPresent(),
                request.getEstimatedHours(), request.isEstimatedHoursPresent(),
                request.getTargetLessonsCount(), request.isTargetLessonsCountPresent(),
                userId
        );
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.updated(saved);
        return saved;
    }

    public Topic duplicate(Topic source, Long userId) {
        ProgramGradeSubject target = source.getProgramGradeSubject();
        Topic copy = topicDuplicateService.duplicate(source, target, userId);
        Topic saved = topicPersistenceService.save(copy);
        topicOperationLogger.duplicated(source, saved);
        return saved;
    }

    public Topic publish(Topic topic, Long userId) {
        topicPublicationService.publish(topic, userId);
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.published(saved);
        return saved;
    }

    public Topic archive(Topic topic, Long userId) {
        topic.archive(userId);
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.archived(saved);
        return saved;
    }

    public Topic restore(Topic topic, Long userId) {
        topic.restore(userId);
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.restored(saved);
        return saved;
    }

    public Topic changeVisibility(Topic topic, VisibilityScope scope, Long userId) {
        topic.changeVisibility(scope, userId);
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.visibilityChanged(saved, scope);
        return saved;
    }

    public Topic delete(Topic topic, Long userId) {
        topicValidationService.validateDeletable(topic);
        topic.markDeleted(userId);
        Topic saved = topicPersistenceService.save(topic);
        topicOperationLogger.deleted(saved);
        return saved;
    }

    public int reorder(ProgramGradeSubject subject, ReorderRequest request, Long userId) {
        return topicReorderService.reorder(subject.getId(), request, userId);
    }
}