package ru.ildar.schoolpoint.cmf.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.cmf.application.dto.ModerationTaskResponse;
import ru.ildar.schoolpoint.cmf.application.service.ModerationService;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.DecisionType;
import ru.ildar.schoolpoint.cmf.domain.enums.ModerationStatus;

@RestController
@RequestMapping("/api/v1/moderation-tasks")
@RequiredArgsConstructor
@Tag(name = "Moderation", description = "Moderation task management API")
public class ModerationController {

    private final ModerationService moderationService;

    @GetMapping
    @Operation(summary = "Search moderation tasks", description = "Search and paginate moderation tasks")
    @PreAuthorize("hasAuthority('MODERATION_VIEW')")
    public Page<ModerationTaskResponse> search(
            @RequestParam(required = false) ModerationStatus status,
            @RequestParam(required = false) Long reviewerId,
            Pageable pageable
    ) {
        return moderationService.search(status, reviewerId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get moderation task by ID", description = "Get moderation task details")
    @PreAuthorize("hasAuthority('MODERATION_VIEW')")
    public ModerationTaskResponse findById(@PathVariable Long id) {
        return moderationService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create moderation task", description = "Create a new moderation task")
    @PreAuthorize("hasAuthority('MODERATION_CREATE')")
    public ModerationTaskResponse create(
            @RequestParam Long draftId,
            @RequestParam ContentType contentType,
            CurrentUser currentUser
    ) {
        return moderationService.createTask(draftId, contentType, currentUser.userId());
    }

    @PostMapping("/{id}/assign")
    @Operation(summary = "Assign reviewer", description = "Assign reviewer to moderation task")
    @PreAuthorize("hasAuthority('MODERATION_ASSIGN')")
    public ModerationTaskResponse assignReviewer(
            @PathVariable Long id,
            @RequestParam Long reviewerId,
            CurrentUser currentUser
    ) {
        return moderationService.assignReviewer(id, reviewerId, currentUser.userId());
    }

    @PostMapping("/{id}/start-review")
    @Operation(summary = "Start review", description = "Start reviewing moderation task")
    @PreAuthorize("hasAuthority('MODERATION_REVIEW')")
    public ModerationTaskResponse startReview(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return moderationService.startReview(id, currentUser.userId());
    }

    @PostMapping("/{id}/decide")
    @Operation(summary = "Submit decision", description = "Submit decision for moderation task")
    @PreAuthorize("hasAuthority('MODERATION_DECIDE')")
    public ModerationTaskResponse submitDecision(
            @PathVariable Long id,
            @RequestParam DecisionType decision,
            @RequestParam(required = false) String comment,
            CurrentUser currentUser
    ) {
        return moderationService.submitDecision(id, currentUser.userId(), decision, comment);
    }

    @PostMapping("/{id}/comments")
    @Operation(summary = "Add comment", description = "Add comment to moderation task")
    @PreAuthorize("hasAuthority('MODERATION_COMMENT')")
    public ModerationTaskResponse addComment(
            @PathVariable Long id,
            @RequestParam String text,
            @RequestParam(required = false) Long parentCommentId,
            CurrentUser currentUser
    ) {
        return moderationService.addComment(id, currentUser.userId(), text, parentCommentId);
    }

    @PostMapping("/{id}/cancel")
    @Operation(summary = "Cancel task", description = "Cancel moderation task")
    @PreAuthorize("hasAuthority('MODERATION_CANCEL')")
    public ModerationTaskResponse cancel(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return moderationService.cancelTask(id, currentUser.userId());
    }
}
