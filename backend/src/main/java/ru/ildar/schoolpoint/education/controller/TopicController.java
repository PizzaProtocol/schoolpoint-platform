package ru.ildar.schoolpoint.education.controller;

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
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.service.TopicService;

@RestController
@RequestMapping("/api/v1/curricula/{curriculumId}/topics")
@RequiredArgsConstructor
@Tag(name = "Topics", description = "Topic management API (context: curriculum)")
public class TopicController {

    private final TopicService topicService;

    @GetMapping
    @Operation(summary = "List topics by curriculum", description = "Get paginated topics for a curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public Page<TopicResponse> findByCurriculum(
            @PathVariable Long curriculumId,
            Pageable pageable
    ) {
        return topicService.findByCurriculum(curriculumId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get topic by ID", description = "Get topic details within curriculum context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public TopicResponse findById(
            @PathVariable Long curriculumId,
            @PathVariable Long id
    ) {
        return topicService.findById(curriculumId, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create topic", description = "Create a new topic within a curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_CREATE)")
    public TopicResponse create(
            @PathVariable Long curriculumId,
            @Valid @RequestBody TopicCreateRequest request,
            CurrentUser currentUser
    ) {
        return topicService.create(curriculumId, request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update topic", description = "Update an existing topic within curriculum context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_EDIT)")
    public TopicResponse update(
            @PathVariable Long curriculumId,
            @PathVariable Long id,
            @Valid @RequestBody TopicUpdateRequest request,
            CurrentUser currentUser
    ) {
        return topicService.update(curriculumId, id, request, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish topic", description = "Publish a DRAFT or previously published topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse publish(
            @PathVariable Long curriculumId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.publish(curriculumId, id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive topic", description = "Archive a published topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse archive(
            @PathVariable Long curriculumId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.archive(curriculumId, id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Restore topic", description = "Restore an archived topic back to DRAFT")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse restore(
            @PathVariable Long curriculumId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.restore(curriculumId, id, currentUser.userId());
    }

    @PatchMapping("/{id}/visibility")
    @Operation(summary = "Change topic visibility", description = "Change visibility scope of a topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_EDIT)")
    public TopicResponse changeVisibility(
            @PathVariable Long curriculumId,
            @PathVariable Long id,
            @Valid @RequestBody TopicVisibilityChangeRequest request,
            CurrentUser currentUser
    ) {
        return topicService.changeVisibility(curriculumId, id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete topic", description = "Soft delete a topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_DELETE)")
    public void delete(
            @PathVariable Long curriculumId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        topicService.delete(curriculumId, id, currentUser.userId());
    }
}
