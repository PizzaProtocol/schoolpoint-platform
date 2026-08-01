package ru.ildar.schoolpoint.approval.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.exception.ApprovalExecutionException;
import ru.ildar.schoolpoint.approval.model.ApprovalKey;
import ru.ildar.schoolpoint.approval.model.ResourceType;
import ru.ildar.schoolpoint.approval.repository.ApprovalRequestRepository;
import ru.ildar.schoolpoint.approval.strategy.ApprovalStrategyRegistry;
import ru.ildar.schoolpoint.approval.strategy.ExecutionResult;
import ru.ildar.schoolpoint.common.exception.BaseException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Slf4j
@Service
@RequiredArgsConstructor
public class ApprovalExecutionService {

    private final ApprovalRequestRepository approvalRequestRepository;
    private final ApprovalStrategyRegistry strategyRegistry;
    private final ApprovalHistoryRecorder historyRecorder;

    @Transactional
    public void execute(Long requestId, Long userId) {
        ApprovalRequestEntity entity = findRequest(requestId);

        if (entity.getStatus() != ApprovalStatus.APPROVED) {
            log.warn("Skip execution for request {}: status is {}, expected APPROVED",
                    entity.getId(), entity.getStatus());
            return;
        }

        var handler = strategyRegistry.resolve(
                ApprovalKey.of(new ResourceType(entity.getResourceType()), entity.getOperation()));

        try {
            ExecutionResult result = handler.execute(entity, userId);

            entity.markImplemented(userId);
            historyRecorder.recordImplemented(requestId, userId, result.message());

            log.info("APPROVAL_EXECUTED requestId={} resourceId={} message={}",
                    requestId, result.resourceId(), result.message());

        } catch (BaseException e) {
            handleExpectedFailure(entity, requestId, userId, e);
        }
    }

    private ApprovalRequestEntity findRequest(Long requestId) {
        return approvalRequestRepository.findById(requestId)
                .orElseThrow(() -> new NotFoundException("Approval request not found: " + requestId));
    }

    private void handleExpectedFailure(ApprovalRequestEntity entity, Long requestId, Long userId, BaseException e) {
        entity.recordFailedAttempt(e.getMessage());
        historyRecorder.recordExecutionFailed(requestId, userId, e.getMessage());

        log.error("APPROVAL_EXECUTION_FAILED requestId={} error={}", requestId, e.getMessage(), e);

        throw new ApprovalExecutionException(
                "Execution failed for request " + requestId + ": " + e.getMessage(), e);
    }
}
