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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.ActivityService;

@RestController
@RequestMapping("/api/v1/activities")
@RequiredArgsConstructor
@Tag(name = "Activities", description = "Activity management API")
public class ActivityController {

    private final ActivityService activityService;

    @GetMapping("/by-lesson/{lessonId}")
    @Operation(summary = "Get activities by lesson", description = "Get activities filtered by lesson")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_VIEW)")
    public Page<ActivityResponse> findByLesson(
            @PathVariable Long lessonId,
            @ParameterObject Pageable pageable
    ) {
        return activityService.findByLesson(lessonId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get activity by ID", description = "Get activity details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_VIEW)")
    public ActivityResponse findById(@PathVariable Long id) {
        return activityService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create activity", description = "Create a new activity")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_CREATE)")
    public ActivityResponse create(
            @Valid @RequestBody ActivityCreateRequest request,
            CurrentUser currentUser
    ) {
        return activityService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update activity", description = "Update an existing activity")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_EDIT)")
    public ActivityResponse update(
            @PathVariable Long id,
            @Valid @RequestBody ActivityUpdateRequest request,
            CurrentUser currentUser
    ) {
        return activityService.update(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete activity", description = "Soft delete an activity")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACTIVITY_DELETE)")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        activityService.delete(id, currentUser.userId());
    }
}
