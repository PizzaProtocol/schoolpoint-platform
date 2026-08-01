package ru.ildar.schoolpoint.approval.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.approval.entity.ApprovalHistoryEntity;
import ru.ildar.schoolpoint.approval.enums.ApprovalAction;
import ru.ildar.schoolpoint.approval.enums.ApprovalHistoryEvent;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.repository.ApprovalHistoryRepository;

/**
 * Single source of truth for recording approval history events.
 *
 * <p>Every state transition in the approval lifecycle flows through this component,
 * ensuring consistent field population and persistence. No other service should
 * instantiate {@link ApprovalHistoryEntity} directly.
 */
@Component
@RequiredArgsConstructor
public class ApprovalHistoryRecorder {

    private final ApprovalHistoryRepository repository;

    @Transactional
    public void recordTransition(Long requestId, ApprovalAction action,
                                 ApprovalStatus oldStatus, ApprovalStatus newStatus,
                                 Long userId, String comment) {
        save(requestId, action.getHistoryEvent(), oldStatus, newStatus, userId, comment);
    }

    @Transactional
    public void recordRequestCreated(Long requestId, Long userId) {
        save(requestId, ApprovalHistoryEvent.REQUEST_CREATED, null, ApprovalStatus.DRAFT, userId, null);
    }

    @Transactional
    public void recordRequestUpdated(Long requestId, Long userId) {
        save(requestId, ApprovalHistoryEvent.REQUEST_UPDATED, ApprovalStatus.DRAFT, ApprovalStatus.DRAFT, userId, null);
    }

    @Transactional
    public void recordCancelled(Long requestId, ApprovalStatus oldStatus, Long userId) {
        save(requestId, ApprovalHistoryEvent.CANCELLED, oldStatus, ApprovalStatus.CANCELLED, userId, null);
    }

    @Transactional
    public void recordImplemented(Long requestId, Long userId, String message) {
        save(requestId, ApprovalHistoryEvent.IMPLEMENTED, ApprovalStatus.APPROVED, ApprovalStatus.IMPLEMENTED, userId, message);
    }

    @Transactional
    public void recordExecutionFailed(Long requestId, Long userId, String errorMessage) {
        save(requestId, ApprovalHistoryEvent.IMPLEMENTED, ApprovalStatus.APPROVED, ApprovalStatus.APPROVED, userId,
                "Execution failed: " + errorMessage);
    }

    @Transactional
    public void recordCommentAdded(Long requestId, Long userId, String comment) {
        save(requestId, ApprovalHistoryEvent.COMMENT_ADDED, null, null, userId, comment);
    }

    private void save(Long requestId, ApprovalHistoryEvent event,
                      ApprovalStatus oldStatus, ApprovalStatus newStatus,
                      Long userId, String comment) {
        repository.save(new ApprovalHistoryEntity(requestId, event, oldStatus, newStatus, userId, comment));
    }
}
