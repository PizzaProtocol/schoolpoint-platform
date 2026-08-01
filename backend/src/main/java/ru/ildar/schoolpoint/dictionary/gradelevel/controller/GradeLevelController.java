package ru.ildar.schoolpoint.dictionary.gradelevel.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelCreateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelDetailResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelUpdateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.service.GradeLevelService;

@Tag(name = "Grade Levels", description = "API for managing grade level dictionary entries")
@RestController
@RequestMapping("/api/v1/grade-levels")
@RequiredArgsConstructor
@Validated
public class GradeLevelController {

    private final GradeLevelService gradeLevelService;

    @Operation(summary = "Search grade levels", description = "Returns a paginated list of grade levels with optional filtering")
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_VIEW)")
    public Page<GradeLevelResponse> search(
            @RequestParam(required = false)
            @Parameter(description = "Filter by education system ID")
            Long educationSystemId,

            @RequestParam(required = false)
            @Parameter(description = "Filter by name (partial match)")
            String name,

            @RequestParam(required = false)
            @Parameter(description = "Filter by active status")
            Boolean isActive,

            @ParameterObject Pageable pageable
    ) {
        return gradeLevelService.search(educationSystemId, name, isActive, pageable);
    }

    @Operation(summary = "Get grade level by ID")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_VIEW)")
    public GradeLevelResponse getById(
            @PathVariable @Positive @Parameter(description = "Grade level ID") Long id
    ) {
        return gradeLevelService.getById(id);
    }

    @Operation(summary = "Get grade level details with usage statistics")
    @GetMapping("/{id}/detail")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_VIEW)")
    public GradeLevelDetailResponse getDetail(
            @PathVariable @Positive @Parameter(description = "Grade level ID") Long id
    ) {
        return gradeLevelService.getDetail(id);
    }

    @Operation(summary = "Create a new grade level")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_CREATE)")
    public GradeLevelResponse create(
            @Valid @RequestBody GradeLevelCreateRequest request,
            CurrentUser currentUser
    ) {
        return gradeLevelService.create(request, currentUser.userId());
    }

    @Operation(summary = "Update an existing grade level")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_EDIT)")
    public GradeLevelResponse update(
            @PathVariable @Positive @Parameter(description = "Grade level ID") Long id,
            @Valid @RequestBody GradeLevelUpdateRequest request,
            CurrentUser currentUser
    ) {
        return gradeLevelService.update(id, request, currentUser.userId());
    }

    @Operation(summary = "Soft delete a grade level")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_SOFT_DELETE)")
    public void delete(
            @PathVariable @Positive @Parameter(description = "Grade level ID") Long id,
            CurrentUser currentUser
    ) {
        gradeLevelService.delete(id, currentUser.userId());
    }

    @Operation(summary = "Activate a grade level")
    @PostMapping("/{id}/activate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_ACTIVATE)")
    public GradeLevelResponse activate(
            @PathVariable @Positive @Parameter(description = "Grade level ID") Long id,
            CurrentUser currentUser
    ) {
        return gradeLevelService.activate(id, currentUser.userId());
    }

    @Operation(summary = "Deactivate a grade level")
    @PostMapping("/{id}/deactivate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_DEACTIVATE)")
    public GradeLevelResponse deactivate(
            @PathVariable @Positive @Parameter(description = "Grade level ID") Long id,
            CurrentUser currentUser
    ) {
        return gradeLevelService.deactivate(id, currentUser.userId());
    }
}
