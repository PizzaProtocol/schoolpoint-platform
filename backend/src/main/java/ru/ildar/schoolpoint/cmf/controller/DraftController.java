package ru.ildar.schoolpoint.cmf.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.cmf.application.dto.DraftCreateRequest;
import ru.ildar.schoolpoint.cmf.application.dto.DraftResponse;
import ru.ildar.schoolpoint.cmf.application.dto.DraftUpdateRequest;
import ru.ildar.schoolpoint.cmf.application.service.DraftService;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.cmf.domain.enums.WorkflowStatus;

@RestController
@RequestMapping("/api/v1/drafts")
@RequiredArgsConstructor
@Tag(name = "Drafts", description = "Draft management API")
public class DraftController {

    private final DraftService draftService;

    @GetMapping
    @Operation(summary = "Search drafts", description = "Search and paginate drafts")
    @PreAuthorize("hasAuthority('DRAFT_VIEW')")
    public Page<DraftResponse> search(
            @Parameter(description = "Content type filter") @RequestParam(required = false) ContentType contentType,
            @Parameter(description = "Workflow status filter") @RequestParam(required = false) WorkflowStatus workflowStatus,
            @Parameter(description = "Author ID filter") @RequestParam(required = false) Long authorId,
            Pageable pageable
    ) {
        return draftService.search(contentType, workflowStatus, authorId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get draft by ID", description = "Get draft details")
    @PreAuthorize("hasAuthority('DRAFT_VIEW')")
    public DraftResponse findById(@PathVariable Long id) {
        return draftService.findById(id);
    }

    @GetMapping("/by-content/{contentType}/{contentId}")
    @Operation(summary = "Get draft by content reference", description = "Get draft by content type and ID")
    @PreAuthorize("hasAuthority('DRAFT_VIEW')")
    public DraftResponse findByContentReference(
            @PathVariable ContentType contentType,
            @PathVariable Long contentId
    ) {
        return draftService.findByContentReference(contentType, contentId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create draft", description = "Create a new draft")
    @PreAuthorize("hasAuthority('DRAFT_CREATE')")
    public DraftResponse create(
            @Valid @RequestBody DraftCreateRequest request,
            CurrentUser currentUser
    ) {
        return draftService.createDraft(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update draft", description = "Update draft content")
    @PreAuthorize("hasAuthority('DRAFT_EDIT')")
    public DraftResponse update(
            @PathVariable Long id,
            @Valid @RequestBody DraftUpdateRequest request,
            CurrentUser currentUser
    ) {
        return draftService.updateDraft(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete draft", description = "Soft delete a draft")
    @PreAuthorize("hasAuthority('DRAFT_DELETE')")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        draftService.deleteDraft(id, currentUser.userId());
    }

    @PatchMapping("/{id}/visibility")
    @Operation(summary = "Change draft visibility", description = "Change draft visibility scope")
    @PreAuthorize("hasAuthority('DRAFT_EDIT')")
    public DraftResponse changeVisibility(
            @PathVariable Long id,
            @RequestParam VisibilityScope scope,
            CurrentUser currentUser
    ) {
        return draftService.changeVisibility(id, scope, currentUser.userId());
    }
}
