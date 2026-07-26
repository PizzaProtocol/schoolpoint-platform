package ru.ildar.schoolpoint.education.controller;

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
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.dto.TopicUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.TopicService;

@RestController
@RequestMapping("/api/v1/topics")
@RequiredArgsConstructor
@Tag(name = "Topics", description = "Topic management API")
public class TopicController {

    private final TopicService topicService;

    @GetMapping
    @Operation(summary = "Search topics", description = "Search and paginate topics")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public Page<TopicResponse> search(
            @Parameter(description = "Search query") @RequestParam(required = false) String search,
            Pageable pageable
    ) {
        return topicService.search(search, pageable);
    }

    @GetMapping("/by-grade-subject/{gradeSubjectId}")
    @Operation(summary = "Get topics by grade subject", description = "Get topics filtered by grade subject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public Page<TopicResponse> findByGradeSubject(
            @PathVariable Long gradeSubjectId,
            Pageable pageable
    ) {
        return topicService.findByGradeSubject(gradeSubjectId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get topic by ID", description = "Get topic details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_VIEW)")
    public TopicResponse findById(@PathVariable Long id) {
        return topicService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create topic", description = "Create a new topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_CREATE)")
    public TopicResponse create(
            @Valid @RequestBody TopicCreateRequest request,
            CurrentUser currentUser
    ) {
        return topicService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update topic", description = "Update an existing topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_EDIT)")
    public TopicResponse update(
            @PathVariable Long id,
            @Valid @RequestBody TopicUpdateRequest request,
            CurrentUser currentUser
    ) {
        return topicService.update(id, request, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @ResponseStatus(HttpStatus.OK)
    @Operation(summary = "Publish topic", description = "Publish a topic, making it available")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_PUBLISH)")
    public TopicResponse publish(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.publish(id, currentUser.userId());
    }

    @PostMapping("/{id}/unpublish")
    @ResponseStatus(HttpStatus.OK)
    @Operation(summary = "Unpublish topic", description = "Unpublish a topic, removing it from active use")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_UNPUBLISH)")
    public TopicResponse unpublish(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return topicService.unpublish(id, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete topic", description = "Soft delete a topic")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TOPIC_DELETE)")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        topicService.delete(id, currentUser.userId());
    }
}
