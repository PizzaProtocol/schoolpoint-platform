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
import ru.ildar.schoolpoint.education.application.dto.ExerciseCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.application.service.ExerciseQueryService;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;

@RestController
@RequestMapping("/api/v1/exercises")
@RequiredArgsConstructor
@Tag(name = "Exercises", description = "Exercise Library API (reusable exercises)")
public class ExerciseController {

    private final ExerciseQueryService exerciseQueryService;
    private final ExerciseCommandService exerciseCommandService;

    @GetMapping
    @Operation(summary = "List exercises", description = "Get paginated exercises with optional filters")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public Page<ExerciseResponse> findAll(
            @Parameter(description = "Search by title or code") @RequestParam(required = false) String search,
            @Parameter(description = "Filter by exercise type") @RequestParam(required = false) ExerciseType type,
            @Parameter(description = "Filter by status") @RequestParam(required = false) ExerciseStatus status,
            @Parameter(description = "Filter by topic ID") @RequestParam(required = false) Long topicId,
            @Parameter(description = "Filter by subject ID") @RequestParam(required = false) Long subjectId,
            @Parameter(description = "Filter by grade ID") @RequestParam(required = false) Long gradeId,
            @ParameterObject Pageable pageable
    ) {
        if (search != null || type != null || status != null || topicId != null || subjectId != null || gradeId != null) {
            return exerciseQueryService.findByFilters(search, type, status, topicId, subjectId, gradeId, pageable);
        }
        return exerciseQueryService.findAll(pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get exercise by ID", description = "Get exercise details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_VIEW)")
    public ExerciseResponse findById(@PathVariable Long id) {
        return exerciseQueryService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create exercise", description = "Create a new exercise in the library")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_CREATE)")
    public ExerciseResponse create(
            @Valid @RequestBody ExerciseCreateRequest request,
            CurrentUser currentUser
    ) {
        return exerciseCommandService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update exercise", description = "Update an existing exercise with program context")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_EDIT)")
    public ExerciseResponse update(
            @PathVariable Long id,
            @Valid @RequestBody ExerciseUpdateRequest request,
            @Parameter(description = "Program context for operation") @RequestParam(required = false) Long programId,
            CurrentUser currentUser
    ) {
        return exerciseCommandService.update(id, request, programId, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish exercise", description = "Publish an exercise (DRAFT → PUBLISHED)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_PUBLISH)")
    public ExerciseResponse publish(@PathVariable Long id, CurrentUser currentUser) {
        return exerciseCommandService.publish(id, currentUser.userId());
    }

    @PostMapping("/{id}/unpublish")
    @Operation(summary = "Unpublish exercise", description = "Unpublish an exercise (PUBLISHED → DRAFT)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_PUBLISH)")
    public ExerciseResponse unpublish(@PathVariable Long id, CurrentUser currentUser) {
        return exerciseCommandService.unpublish(id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive exercise", description = "Archive an exercise")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_ARCHIVE)")
    public ExerciseResponse archive(@PathVariable Long id, CurrentUser currentUser) {
        return exerciseCommandService.archive(id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Unarchive exercise", description = "Restore an archived exercise to DRAFT (ARCHIVED → DRAFT)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_ARCHIVE)")
    public ExerciseResponse restore(@PathVariable Long id, CurrentUser currentUser) {
        return exerciseCommandService.restore(id, currentUser.userId());
    }

    @PostMapping("/{id}/restore-deleted")
    @Operation(summary = "Restore deleted exercise", description = "Restore a soft-deleted exercise (isDeleted → false)")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_RESTORE)")
    public ExerciseResponse restoreDeleted(@PathVariable Long id, CurrentUser currentUser) {
        return exerciseCommandService.restoreDeleted(id, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete exercise", description = "Soft delete an exercise")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_DELETE)")
    public void delete(@PathVariable Long id, CurrentUser currentUser) {
        exerciseCommandService.delete(id, currentUser.userId());
    }

    @PostMapping("/{id}/copy")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Copy exercise", description = "Create an editable copy of an exercise in the current school workspace")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EXERCISE_CREATE)")
    public ExerciseResponse copy(@PathVariable Long id, CurrentUser currentUser) {
        return exerciseCommandService.copy(id, currentUser.userId());
    }
}
