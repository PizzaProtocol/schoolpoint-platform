package ru.ildar.schoolpoint.cmf.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.cmf.application.dto.DraftResponse;
import ru.ildar.schoolpoint.cmf.application.service.WorkflowService;

@RestController
@RequestMapping("/api/v1/drafts")
@RequiredArgsConstructor
@Tag(name = "Workflow", description = "Draft workflow management API")
public class WorkflowController {

    private final WorkflowService workflowService;

    @PostMapping("/{id}/submit")
    @Operation(summary = "Submit draft", description = "Submit draft for review")
    @PreAuthorize("hasAuthority('DRAFT_SUBMIT')")
    public DraftResponse submit(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return workflowService.submit(id, currentUser.userId());
    }

    @PostMapping("/{id}/assign-reviewer")
    @Operation(summary = "Assign reviewer", description = "Assign reviewer to draft")
    @PreAuthorize("hasAuthority('DRAFT_ASSIGN_REVIEWER')")
    public DraftResponse assignReviewer(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return workflowService.assignReviewer(id, currentUser.userId());
    }

    @PostMapping("/{id}/approve")
    @Operation(summary = "Approve draft", description = "Approve draft")
    @PreAuthorize("hasAuthority('DRAFT_APPROVE')")
    public DraftResponse approve(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return workflowService.approve(id, currentUser.userId());
    }

    @PostMapping("/{id}/request-changes")
    @Operation(summary = "Request changes", description = "Request changes for draft")
    @PreAuthorize("hasAuthority('DRAFT_REVIEW')")
    public DraftResponse requestChanges(
            @PathVariable Long id,
            @RequestParam(required = false) String comment,
            CurrentUser currentUser
    ) {
        return workflowService.requestChanges(id, currentUser.userId(), comment);
    }

    @PostMapping("/{id}/reject")
    @Operation(summary = "Reject draft", description = "Reject draft")
    @PreAuthorize("hasAuthority('DRAFT_REVIEW')")
    public DraftResponse reject(
            @PathVariable Long id,
            @RequestParam(required = false) String comment,
            CurrentUser currentUser
    ) {
        return workflowService.reject(id, currentUser.userId(), comment);
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive draft", description = "Archive published draft")
    @PreAuthorize("hasAuthority('DRAFT_ARCHIVE')")
    public DraftResponse archive(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return workflowService.archive(id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Restore draft", description = "Restore archived draft")
    @PreAuthorize("hasAuthority('DRAFT_RESTORE')")
    public DraftResponse restore(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return workflowService.restore(id, currentUser.userId());
    }
}
