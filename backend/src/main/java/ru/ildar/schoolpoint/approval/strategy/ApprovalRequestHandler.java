package ru.ildar.schoolpoint.approval.strategy;

import ru.ildar.schoolpoint.approval.dto.CreateApprovalRequest;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.model.ApprovalKey;

public interface ApprovalRequestHandler {

    ApprovalKey key();

    void validate(CreateApprovalRequest request);

    void validatePayload(String payload);

    ExecutionResult execute(ApprovalRequestEntity request, Long userId);
}
