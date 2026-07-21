package ru.ildar.schoolpoint.cmf.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.cmf.application.dto.ModerationTaskResponse;
import ru.ildar.schoolpoint.cmf.application.mapper.ModerationTaskMapper;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.DecisionType;
import ru.ildar.schoolpoint.cmf.domain.enums.ModerationStatus;
import ru.ildar.schoolpoint.cmf.domain.model.ModerationTask;
import ru.ildar.schoolpoint.cmf.infrastructure.repository.ModerationTaskRepository;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ModerationService {

    private final ModerationTaskRepository moderationTaskRepository;
    private final ModerationTaskMapper moderationTaskMapper;
    private final Audit audit;

    public Page<ModerationTaskResponse> search(ModerationStatus status, Long reviewerId, Pageable pageable) {
        return moderationTaskRepository.search(status, reviewerId, pageable)
                .map(moderationTaskMapper::toResponse);
    }

    public ModerationTaskResponse findById(Long id) {
        return moderationTaskRepository.findByIdAndIsDeletedFalse(id)
                .map(moderationTaskMapper::toResponse)
                .orElseThrow(() -> new NotFoundException("ModerationTask not found: " + id));
    }

    @Transactional
    public ModerationTaskResponse createTask(Long draftId, ContentType contentType, Long userId) {
        ModerationTask task = new ModerationTask(draftId, contentType, userId);
        ModerationTask saved = moderationTaskRepository.save(task);
        log.info("Created ModerationTask: id={}, draftId={}", saved.getId(), draftId);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_MODERATION", saved.getId().toString(),
                    String.valueOf(draftId),
                    ContentDetails.created("CMF_MODERATION", saved.getId().toString(), String.valueOf(draftId)))
            .by(userId, null, null, null)
            .commit();
        return moderationTaskMapper.toResponse(saved);
    }

    @Transactional
    public ModerationTaskResponse assignReviewer(Long taskId, Long reviewerId, Long assignedById) {
        ModerationTask task = moderationTaskRepository.findByIdAndIsDeletedFalse(taskId)
                .orElseThrow(() -> new NotFoundException("ModerationTask not found: " + taskId));

        task.assignReviewer(reviewerId, assignedById);

        ModerationTask saved = moderationTaskRepository.save(task);
        log.info("Assigned reviewer for ModerationTask: id={}, reviewerId={}", taskId, reviewerId);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_MODERATION", taskId.toString(),
                    String.valueOf(taskId),
                    ContentDetails.of("CMF_MODERATION", taskId.toString(), String.valueOf(taskId), "REVIEWER_ASSIGNED"))
            .by(assignedById, null, null, null)
            .commit();
        return moderationTaskMapper.toResponse(saved);
    }

    @Transactional
    public ModerationTaskResponse startReview(Long taskId, Long userId) {
        ModerationTask task = moderationTaskRepository.findByIdAndIsDeletedFalse(taskId)
                .orElseThrow(() -> new NotFoundException("ModerationTask not found: " + taskId));

        task.startReview(userId);

        ModerationTask saved = moderationTaskRepository.save(task);
        log.info("Started review for ModerationTask: id={}", taskId);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_MODERATION", taskId.toString(),
                    String.valueOf(taskId),
                    ContentDetails.of("CMF_MODERATION", taskId.toString(), String.valueOf(taskId), "REVIEW_STARTED"))
            .by(userId, null, null, null)
            .commit();
        return moderationTaskMapper.toResponse(saved);
    }

    @Transactional
    public ModerationTaskResponse submitDecision(Long taskId, Long reviewerId, 
                                                 DecisionType decision, String comment) {
        ModerationTask task = moderationTaskRepository.findByIdAndIsDeletedFalse(taskId)
                .orElseThrow(() -> new NotFoundException("ModerationTask not found: " + taskId));

        task.submitDecision(reviewerId, decision, comment);

        ModerationTask saved = moderationTaskRepository.save(task);
        log.info("Submitted decision for ModerationTask: id={}, decision={}", taskId, decision);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_MODERATION", taskId.toString(),
                    String.valueOf(taskId),
                    ContentDetails.of("CMF_MODERATION", taskId.toString(), String.valueOf(taskId), "DECISION_" + decision.name()))
            .by(reviewerId, null, null, null)
            .commit();
        return moderationTaskMapper.toResponse(saved);
    }

    @Transactional
    public ModerationTaskResponse addComment(Long taskId, Long authorId, String text, Long parentCommentId) {
        ModerationTask task = moderationTaskRepository.findByIdAndIsDeletedFalse(taskId)
                .orElseThrow(() -> new NotFoundException("ModerationTask not found: " + taskId));

        task.addComment(authorId, text, parentCommentId);

        ModerationTask saved = moderationTaskRepository.save(task);
        log.info("Added comment to ModerationTask: id={}", taskId);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_MODERATION", taskId.toString(),
                    String.valueOf(taskId),
                    ContentDetails.of("CMF_MODERATION", taskId.toString(), String.valueOf(taskId), "COMMENT_ADDED"))
            .by(authorId, null, null, null)
            .commit();
        return moderationTaskMapper.toResponse(saved);
    }

    @Transactional
    public ModerationTaskResponse cancelTask(Long taskId, Long userId) {
        ModerationTask task = moderationTaskRepository.findByIdAndIsDeletedFalse(taskId)
                .orElseThrow(() -> new NotFoundException("ModerationTask not found: " + taskId));

        task.cancel(userId);

        ModerationTask saved = moderationTaskRepository.save(task);
        log.info("Cancelled ModerationTask: id={}", taskId);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_MODERATION", taskId.toString(),
                    String.valueOf(taskId),
                    ContentDetails.of("CMF_MODERATION", taskId.toString(), String.valueOf(taskId), "CANCELLED"))
            .by(userId, null, null, null)
            .commit();
        return moderationTaskMapper.toResponse(saved);
    }
}
