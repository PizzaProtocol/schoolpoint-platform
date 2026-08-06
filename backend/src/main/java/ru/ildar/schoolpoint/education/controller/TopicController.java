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
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.service.TopicService;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;

@RestController
@RequestMapping("/api/v1/program-grade-subjects/{subjectId}/topics")
@RequiredArgsConstructor
@Tag(name = "Topics", description = "Topic management API (context: program grade subject)")
public class TopicController {

    private final TopicService topicService;

    @GetMapping
    @Operation(summary = "List topics by program grade subject", description = "Get paginated topics for a subject with search and status filter")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public Page<TopicResponse> findByProgramGradeSubject(
            @PathVariable Long subjectId,
            @Parameter(description = "Search by title or code") @RequestParam(required = false) String search,
            @Parameter(description = "Filter by status: DRAFT, PUBLISHED, ARCHIVED") @RequestParam(required = false) TopicStatus status,
            @ParameterObject Pageable pageable
    ) {
        return topicService.findByProgramGradeSubject(subjectId, search, status, pageable);
    }

    @PostMapping("/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reorder topics", description = "Reorder topics within a subject (full list of ids with new sortOrder)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_EDIT)")
    public void reorder(
            @PathVariable Long subjectId,
            @Valid @RequestBody ReorderRequest request,
            CurrentUser currentUser
    ) {
        topicService.reorder(subjectId, request, currentUser.userId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get topic by ID", description = "Get topic details within subject context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public TopicResponse findById(
            @PathVariable Long subjectId,
            @PathVariable Long id
    ) {
        return topicService.findById(subjectId, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create topic", description = "Create a new topic within a program grade subject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_CREATE)")
    public TopicResponse create(
            @PathVariable Long subjectId,
            @Valid @RequestBody TopicCreateRequest request,
            CurrentUser currentUser
    ) {
        return topicService.create(subjectId, request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update topic", description = "Update an existing topic within subject context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_EDIT)")
    public TopicResponse update(
            @PathVariable Long subjectId,
            @PathVariable Long id,
            @Valid @RequestBody TopicUpdateRequest request,
            CurrentUser currentUser
    ) {
        return topicService.update(subjectId, id, request, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish topic", description = "Publish a DRAFT or previously published topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse publish(
            @PathVariable Long subjectId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.publish(subjectId, id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive topic", description = "Archive a published topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse archive(
            @PathVariable Long subjectId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.archive(subjectId, id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Restore topic", description = "Restore an archived topic back to DRAFT")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse restore(
            @PathVariable Long subjectId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.restore(subjectId, id, currentUser.userId());
    }

    @PatchMapping("/{id}/visibility")
    @Operation(summary = "Change topic visibility", description = "Change visibility scope of a topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_EDIT)")
    public TopicResponse changeVisibility(
            @PathVariable Long subjectId,
            @PathVariable Long id,
            @Valid @RequestBody TopicVisibilityChangeRequest request,
            CurrentUser currentUser
    ) {
        return topicService.changeVisibility(subjectId, id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete topic", description = "Soft delete a topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_DELETE)")
    public void delete(
            @PathVariable Long subjectId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        topicService.delete(subjectId, id, currentUser.userId());
    }
}
