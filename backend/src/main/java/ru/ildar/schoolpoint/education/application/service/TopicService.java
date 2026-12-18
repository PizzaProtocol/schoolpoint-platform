package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.common.exception.ForbiddenException;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicVisibilityChangeRequest;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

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
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;

    @Transactional
    public TopicResponse create(Long subjectId, TopicCreateRequest request, Long userId) {
        guardCanCreateTopic(subjectId);
        ProgramGradeSubject subject = editableStructureService.resolveProgramGradeSubject(subjectId, userId);
        Topic saved = topicCommandService.create(subject, request, userId);
        topicAuditService.recordCreated(saved, userId);
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse update(Long subjectId, Long id, TopicUpdateRequest request, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Integer oldTargetLessonsCount = topic.getTargetLessonsCount();
        Topic saved = topicCommandService.update(topic, request, userId);
        topicAuditService.recordUpdated(saved, userId, oldTargetLessonsCount, saved.getTargetLessonsCount());
        return topicQueryService.toResponse(saved);
    }

    /**
     * Частичное обновление темы (PATCH, ADR-002) — presence-семантика.
     * <p>
     * Порядок проверок: права доступа (на уровне security-фильтра и
     * {@code @PreAuthorize}) → существование темы
     * ({@link EditableStructureService#resolveTopic(Long, Long, Long)}) →
     * валидация присутствующих полей запроса
     * ({@link TopicCommandService#patch(Topic, TopicPatchRequest, Long)}).
     */
    @Transactional
    public TopicResponse patch(Long subjectId, Long id, TopicPatchRequest request, Long userId) {
        Topic topic = editableStructureService.resolveTopic(subjectId, id, userId);
        Integer oldTargetLessonsCount = topic.getTargetLessonsCount();
        Topic saved = topicCommandService.patch(topic, request, userId);
        topicAuditService.recordUpdated(saved, userId, oldTargetLessonsCount, saved.getTargetLessonsCount());
        return topicQueryService.toResponse(saved);
    }

    @Transactional
    public TopicResponse duplicate(Long subjectId, Long id, Long userId) {
        guardCanCreateTopic(subjectId);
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

    /**
     * Blocks Content Manager from directly creating Topics on published programs.
     * CM must use the Topic Proposal workflow (POST /topic-proposals) instead.
     * Administrator retains direct Topic creation via ADR-014.
     */
    private void guardCanCreateTopic(Long subjectId) {
        ProgramGradeSubject pgs = programGradeSubjectRepository.findById(subjectId)
                .orElseThrow(() -> new ru.ildar.schoolpoint.common.exception.NotFoundException(
                        "ProgramGradeSubject not found: " + subjectId));
        Program program = pgs.getProgramGrade().getProgram();
        if (program.isPublished() && !currentUserHasPermission(PermissionCode.PROGRAM_EDIT)) {
            throw new ForbiddenException(
                    "Content Manager cannot directly create topics in a published program. "
                            + "Use POST /api/v1/topic-proposals to propose a new topic.");
        }
    }

    private boolean currentUserHasPermission(String permissionCode) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return false;
        }
        return auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals(permissionCode));
    }
}