package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalRejectRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalResponse;
import ru.ildar.schoolpoint.education.application.service.TopicProposalService;
import ru.ildar.schoolpoint.education.domain.model.TopicProposalStatus;

@RestController
@RequestMapping("/api/v1/topic-proposals")
@RequiredArgsConstructor
@Tag(name = "Topic Proposals", description = "Topic proposal workflow API")
public class TopicProposalController {

    private final TopicProposalService topicProposalService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create topic proposal",
            description = "Content Manager proposes a new topic for a program grade subject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_CREATE)")
    public TopicProposalResponse create(
            @Valid @RequestBody TopicProposalCreateRequest request,
            CurrentUser currentUser
    ) {
        return topicProposalService.createProposal(request, currentUser.userId());
    }

    @GetMapping("/my")
    @Operation(summary = "List own topic proposals",
            description = "Content Manager views their own topic proposals")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_VIEW_OWN)")
    public Page<TopicProposalResponse> listMy(
            @Parameter(description = "Filter by status") @RequestParam(required = false) TopicProposalStatus status,
            @ParameterObject Pageable pageable,
            CurrentUser currentUser
    ) {
        return topicProposalService.getMyProposals(currentUser.userId(), status, pageable);
    }

    @GetMapping
    @Operation(summary = "List all topic proposals",
            description = "Administrator views all topic proposals with optional status filter")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_VIEW_ALL)")
    public Page<TopicProposalResponse> listAll(
            @Parameter(description = "Filter by status") @RequestParam(required = false) TopicProposalStatus status,
            @ParameterObject Pageable pageable
    ) {
        return topicProposalService.getAllProposals(status, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get topic proposal by ID")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_VIEW_ALL) OR hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_VIEW_OWN)")
    public TopicProposalResponse getById(@PathVariable Long id) {
        return topicProposalService.getById(id);
    }

    @PostMapping("/{id}/approve")
    @Operation(summary = "Approve topic proposal",
            description = "Administrator approves proposal and creates Topic via ADR-014")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_APPROVE)")
    public TopicProposalResponse approve(
            @PathVariable Long id,
            @Parameter(description = "Optional review comment") @RequestParam(required = false) String reviewComment,
            CurrentUser currentUser
    ) {
        return topicProposalService.approveProposal(id, reviewComment, currentUser.userId());
    }

    @PostMapping("/{id}/reject")
    @Operation(summary = "Reject topic proposal",
            description = "Administrator rejects proposal with required reason")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_REJECT)")
    public TopicProposalResponse reject(
            @PathVariable Long id,
            @Valid @RequestBody TopicProposalRejectRequest request,
            CurrentUser currentUser
    ) {
        return topicProposalService.rejectProposal(id, request, currentUser.userId());
    }

    @PostMapping("/{id}/cancel")
    @Operation(summary = "Cancel own pending topic proposal",
            description = "Content Manager cancels their own pending proposal")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PROPOSAL_CANCEL)")
    public TopicProposalResponse cancel(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicProposalService.cancelProposal(id, currentUser.userId());
    }
}
