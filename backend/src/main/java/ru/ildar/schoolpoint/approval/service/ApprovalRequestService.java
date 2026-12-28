package ru.ildar.schoolpoint.approval.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.approval.dto.ApprovalRequestResponse;
import ru.ildar.schoolpoint.approval.dto.ApprovalHistoryResponse;
import ru.ildar.schoolpoint.approval.dto.CreateApprovalRequest;
import ru.ildar.schoolpoint.approval.dto.UpdateApprovalRequest;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.mapper.ApprovalRequestMapper;
import ru.ildar.schoolpoint.approval.mapper.ApprovalHistoryMapper;
import ru.ildar.schoolpoint.approval.model.ApprovalKey;
import ru.ildar.schoolpoint.approval.model.ResourceType;
import ru.ildar.schoolpoint.approval.repository.ApprovalRequestRepository;
import ru.ildar.schoolpoint.approval.repository.ApprovalHistoryRepository;
import ru.ildar.schoolpoint.approval.strategy.ApprovalStrategyRegistry;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ApprovalRequestService {

    private final ApprovalRequestRepository approvalRequestRepository;
    private final ApprovalHistoryRepository approvalHistoryRepository;
    private final ApprovalRequestMapper approvalRequestMapper;
    private final ApprovalHistoryMapper approvalHistoryMapper;
    private final ApprovalStrategyRegistry strategyRegistry;
    private final ApprovalHistoryRecorder historyRecorder;

    @Transactional
    public ApprovalRequestResponse create(CreateApprovalRequest request, Long userId) {
        var handler = strategyRegistry.resolve(
                ApprovalKey.of(new ResourceType(request.getResourceType()), request.getOperation()));
        handler.validate(request);

        ApprovalRequestEntity entity = approvalRequestRepository.save(
                ApprovalRequestEntity.create(
                        request.getResourceType(),
                        request.getOperation(),
                        request.getTitle(),
                        request.getDescription(),
                        request.getPayload(),
                        request.getTargetResourceId(),
                        userId
                )
        );
        historyRecorder.recordRequestCreated(entity.getId(), userId);

        log.info("APPROVAL_REQUEST_CREATED id={} resourceType={} operation={} userId={}",
                entity.getId(), request.getResourceType(), request.getOperation(), userId);

        return approvalRequestMapper.toResponse(entity);
    }

    public ApprovalRequestResponse findById(Long id) {
        ApprovalRequestEntity entity = findActive(id);
        return approvalRequestMapper.toResponse(entity);
    }

    public boolean existsById(Long id) {
        return approvalRequestRepository.existsById(id);
    }

    public List<ApprovalHistoryResponse> getHistory(Long id) {
        return approvalHistoryMapper.toResponseList(
                approvalHistoryRepository.findByRequestIdOrderByCreatedAtAsc(id));
    }

    public Page<ApprovalRequestResponse> search(String resourceType, ApprovalStatus status, Long createdBy, Pageable pageable) {
        return approvalRequestRepository.search(resourceType, status, createdBy, pageable)
                .map(approvalRequestMapper::toResponse);
    }

    @Transactional
    public ApprovalRequestResponse update(Long id, UpdateApprovalRequest request, Long userId) {
        ApprovalRequestEntity entity = findActive(id);

        var handler = strategyRegistry.resolve(
                ApprovalKey.of(new ResourceType(entity.getResourceType()), entity.getOperation()));

        String mergedPayload = request.getPayload() != null ? request.getPayload() : entity.getPayload();
        handler.validatePayload(mergedPayload);

        entity.updateContent(
                request.getTitle() != null ? request.getTitle() : entity.getTitle(),
                request.getDescription() != null ? request.getDescription() : entity.getDescription(),
                mergedPayload,
                userId
        );
        historyRecorder.recordRequestUpdated(entity.getId(), userId);

        return approvalRequestMapper.toResponse(entity);
    }

    @Transactional
    public void cancel(Long id, Long userId) {
        ApprovalRequestEntity entity = findActive(id);
        ApprovalStatus oldStatus = entity.getStatus();
        entity.markCancelled(userId);
        historyRecorder.recordCancelled(entity.getId(), oldStatus, userId);
    }

    private ApprovalRequestEntity findActive(Long id) {
        return approvalRequestRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Approval request not found: " + id));
    }
}
