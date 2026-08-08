package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicVisibilityChangeRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Оркестрационный Application Service над {@link Topic}.
 * <p>
 * Координирует только выполнение use case'ов и не содержит ни бизнес-
 * алгоритмов, ни технических деталей:
 * <ul>
 *   <li>{@link EditableStructureService} — разрешение рабочей структуры (ADR-014)</li>
 *   <li>{@link TopicCommandService} — все команды (валидация, мутация, персистентность, лог)</li>
 *   <li>{@link TopicQueryService} — построение {@link TopicResponse}</li>
 *   <li>{@link TopicAuditService} — аудит</li>
 * </ul>
 * <p>
 * Сервис не знает о JPA, не содержит {@code log.info(...)}, не вызывает
 * инфраструктурные helper-классы.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TopicService {

    private final EditableStructureService editableStructureService;
    private final TopicCommandService topicCommandService;
    private final TopicQueryService topicQueryService;
    private final TopicAuditService topicAuditService;

    @Transactional
    public TopicResponse create(Long subjectId, TopicCreateRequest request, Long userId) {
        ProgramGradeSubject subject = editableStructureService.resolveProgramGradeSubject(subjectId, userId);
        Topic saved = topicCommandService.create(subject, request, userId);
        topicAuditService.recordCreated(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse update(Long subjectId, Long id, TopicUpdateRequest request, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic saved = topicCommandService.update(topic, request, userId);
        topicAuditService.recordUpdated(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse duplicate(Long subjectId, Long id, Long userId) {
        Topic source = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic saved = topicCommandService.duplicate(source, userId);
        topicAuditService.recordDuplicated(source, saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse publish(Long subjectId, Long id, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic saved = topicCommandService.publish(topic, userId);
        topicAuditService.recordPublished(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse archive(Long subjectId, Long id, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic saved = topicCommandService.archive(topic, userId);
        topicAuditService.recordArchived(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse restore(Long subjectId, Long id, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic saved = topicCommandService.restore(topic, userId);
        topicAuditService.recordRestored(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse changeVisibility(Long subjectId, Long id, TopicVisibilityChangeRequest request, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic saved = topicCommandService.changeVisibility(topic, request.getVisibilityScope(), userId);
        topicAuditService.recordVisibilityChanged(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public void delete(Long subjectId, Long id, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Topic deleted = topicCommandService.delete(topic, userId);
        topicAuditService.recordDeleted(deleted, userId);
    }

    @Transactional
    public void reorder(Long subjectId, ReorderRequest request, Long userId) {
        ProgramGradeSubject subject = editableStructureService.resolveProgramGradeSubject(subjectId, userId);
        int count = topicCommandService.reorder(subject, request, userId);
        topicAuditService.recordReordered(subject, count, userId);
    }
}