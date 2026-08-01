package ru.ildar.schoolpoint.approval.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.approval.dto.ApprovalRequestResponse;
import ru.ildar.schoolpoint.approval.dto.CreateApprovalRequest;
import ru.ildar.schoolpoint.approval.dto.UpdateApprovalRequest;
import ru.ildar.schoolpoint.approval.enums.ApprovalStatus;
import ru.ildar.schoolpoint.approval.service.ApprovalRequestService;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

@RestController
@RequestMapping("/api/v1/approval-requests")
@RequiredArgsConstructor
@Tag(name = "Approval Requests", description = "Approval request management API")
public class ApprovalRequestController {

    private final ApprovalRequestService approvalRequestService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create approval request", description = "Creates a new approval request in DRAFT status")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_CREATE)")
    public ApprovalRequestResponse create(
            @Valid @RequestBody CreateApprovalRequest request,
            CurrentUser currentUser
    ) {
        return approvalRequestService.create(request, currentUser.userId());
    }

    @GetMapping
    @Operation(summary = "Search approval requests", description = "Searches and paginates approval requests with optional filters")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_VIEW_ALL)")
    public Page<ApprovalRequestResponse> search(
            @RequestParam(required = false) String resourceType,
            @RequestParam(required = false) ApprovalStatus status,
            @RequestParam(required = false) Long createdBy,
            @ParameterObject Pageable pageable
    ) {
        return approvalRequestService.search(resourceType, status, createdBy, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get approval request by ID")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_VIEW_ALL)")
    public ApprovalRequestResponse findById(@PathVariable Long id) {
        return approvalRequestService.findById(id);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update approval request", description = "Updates a DRAFT approval request")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_CREATE)")
    public ApprovalRequestResponse update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateApprovalRequest request,
            CurrentUser currentUser
    ) {
        return approvalRequestService.update(id, request, currentUser.userId());
    }

    @PostMapping("/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Cancel approval request")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).APPROVAL_REQUEST_CANCEL)")
    public void cancel(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        approvalRequestService.cancel(id, currentUser.userId());
    }
}
