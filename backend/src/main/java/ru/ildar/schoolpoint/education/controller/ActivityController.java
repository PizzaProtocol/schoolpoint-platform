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
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.service.ActivityService;

@RestController
@RequestMapping("/api/v1/lessons/{lessonId}/activities")
@RequiredArgsConstructor
@Tag(name = "Activities", description = "Activity management API (context: lesson)")
public class ActivityController {

    private final ActivityService activityService;

    @GetMapping
    @Operation(summary = "List activities by lesson", description = "Get paginated activities for a lesson with search")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_VIEW)")
    public Page<ActivityResponse> findByLesson(
            @PathVariable Long lessonId,
            @Parameter(description = "Search by title or code") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable
    ) {
        return activityService.findByLesson(lessonId, search, pageable);
    }

    @PostMapping("/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reorder activities", description = "Reorder activities within a lesson (full list of ids with new sortOrder)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_EDIT)")
    public void reorder(
            @PathVariable Long lessonId,
            @Valid @RequestBody ReorderRequest request,
            CurrentUser currentUser
    ) {
        activityService.reorder(lessonId, request, currentUser.userId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get activity by ID", description = "Get activity details within lesson context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_VIEW)")
    public ActivityResponse findById(
            @PathVariable Long lessonId,
            @PathVariable Long id
    ) {
        return activityService.findById(lessonId, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create activity", description = "Create a new activity within a lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_CREATE)")
    public ActivityResponse create(
            @PathVariable Long lessonId,
            @Valid @RequestBody ActivityCreateRequest request,
            CurrentUser currentUser
    ) {
        return activityService.create(lessonId, request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update activity", description = "Update an existing activity within lesson context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_EDIT)")
    public ActivityResponse update(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            @Valid @RequestBody ActivityUpdateRequest request,
            CurrentUser currentUser
    ) {
        return activityService.update(lessonId, id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete activity", description = "Soft delete an activity")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_DELETE)")
    public void delete(
            @PathVariable Long lessonId,
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        activityService.delete(lessonId, id, currentUser.userId());
    }
}
