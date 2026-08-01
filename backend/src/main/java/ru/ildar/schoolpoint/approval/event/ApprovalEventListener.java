package ru.ildar.schoolpoint.approval.event;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.approval.service.ApprovalExecutionService;

@Slf4j
@Component
@RequiredArgsConstructor
public class ApprovalEventListener {

    private final ApprovalExecutionService approvalExecutionService;

    @EventListener
    @Transactional
    public void handleApproved(ApprovalApprovedEvent event) {
        log.info("Handling ApprovalApprovedEvent requestId={} resourceType={}",
                event.requestId(), event.resourceType());
        approvalExecutionService.execute(event.requestId(), event.approvedBy());
    }
}
