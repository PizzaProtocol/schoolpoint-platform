package ru.ildar.schoolpoint.approval.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.approval.dto.ApprovalRequestResponse;
import ru.ildar.schoolpoint.approval.dto.TransitionRequest;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.event.ApprovalApprovedEvent;
import ru.ildar.schoolpoint.approval.mapper.ApprovalRequestMapper;
import ru.ildar.schoolpoint.approval.repository.ApprovalRequestRepository;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ApprovalWorkflowService {

    private final ApprovalRequestRepository approvalRequestRepository;
    private final ApprovalRequestMapper approvalRequestMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final ApprovalHistoryRecorder historyRecorder;

    public ApprovalRequestResponse transition(Long id, TransitionRequest request, Long userId) {
        ApprovalRequestEntity entity = findActive(id);
        ApprovalStatus current = entity.getStatus();

        entity.transition(request.getAction(), userId);

        ApprovalStatus next = entity.getStatus();
        historyRecorder.recordTransition(id, request.getAction(), current, next, userId, request.getComment());

        log.info("APPROVAL_TRANSITION id={} from={} to={} action={} userId={}",
                id, current, next, request.getAction(), userId);

        if (next == ApprovalStatus.APPROVED) {
            eventPublisher.publishEvent(new ApprovalApprovedEvent(
                    entity.getId(), entity.getResourceType(), userId));
        }

        return approvalRequestMapper.toResponse(entity);
    }

    private ApprovalRequestEntity findActive(Long id) {
        return approvalRequestRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Approval request not found: " + id));
    }
}
