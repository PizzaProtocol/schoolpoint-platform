package ru.ildar.schoolpoint.approval.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.approval.dto.ApprovalHistoryResponse;
import ru.ildar.schoolpoint.approval.dto.ApprovalRequestResponse;
import ru.ildar.schoolpoint.approval.dto.CreateCommentRequest;
import ru.ildar.schoolpoint.approval.dto.TransitionRequest;
import ru.ildar.schoolpoint.approval.mapper.ApprovalHistoryMapper;
import ru.ildar.schoolpoint.approval.repository.ApprovalHistoryRepository;
import ru.ildar.schoolpoint.approval.repository.ApprovalRequestRepository;
import ru.ildar.schoolpoint.approval.service.ApprovalHistoryRecorder;
import ru.ildar.schoolpoint.approval.service.ApprovalWorkflowService;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.List;

@RestController
@RequestMapping("/api/v1/approval-requests")
@RequiredArgsConstructor
@Tag(name = "Approval Workflow", description = "Approval workflow transition API")
public class ApprovalTransitionController {

    private final ApprovalWorkflowService approvalWorkflowService;
    private final ApprovalRequestRepository approvalRequestRepository;
    private final ApprovalHistoryRepository approvalHistoryRepository;
    private final ApprovalHistoryMapper approvalHistoryMapper;
    private final ApprovalHistoryRecorder historyRecorder;

    @PostMapping("/{id}/transitions")
    @Operation(summary = "Execute transition", description = "Executes a workflow transition on an approval request")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_REVIEW)")
    public ApprovalRequestResponse transition(
            @PathVariable Long id,
            @Valid @RequestBody TransitionRequest request,
            CurrentUser currentUser
    ) {
        return approvalWorkflowService.transition(id, request, currentUser.userId());
    }

    @GetMapping("/{id}/history")
    @Operation(summary = "Get approval request history", description = "Returns the history of all transitions for a request")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_VIEW_ALL)")
    public List<ApprovalHistoryResponse> history(@PathVariable Long id) {
        var entities = approvalHistoryRepository.findByRequestIdOrderByCreatedAtAsc(id);
        return approvalHistoryMapper.toResponseList(entities);
    }

    @PostMapping("/{id}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add comment", description = "Adds a comment to an approval request")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_REVIEW)")
    public void addComment(
            @PathVariable Long id,
            @Valid @RequestBody CreateCommentRequest request,
            CurrentUser currentUser
    ) {
        if (!approvalRequestRepository.existsById(id)) {
            throw new NotFoundException("Approval request not found: " + id);
        }

        historyRecorder.recordCommentAdded(id, currentUser.userId(), request.getComment());
    }
}
