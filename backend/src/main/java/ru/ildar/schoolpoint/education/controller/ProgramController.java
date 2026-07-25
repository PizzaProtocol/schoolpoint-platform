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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.ProgramCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramService;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Tag(name = "Programs", description = "Program management API")
public class ProgramController {

    private final ProgramService programService;

    @GetMapping
    @Operation(summary = "Search programs", description = "Search and paginate programs")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> search(
            @Parameter(description = "Search query") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable
    ) {
        return programService.search(search, pageable);
    }

    @GetMapping("/by-education-system/{educationSystemId}")
    @Operation(summary = "Get programs by education system", description = "Get programs filtered by education system")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> findByEducationSystem(
            @PathVariable Long educationSystemId,
            @ParameterObject Pageable pageable
    ) {
        return programService.findByEducationSystem(educationSystemId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get program by ID", description = "Get program details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramResponse findById(@PathVariable Long id) {
        return programService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create program", description = "Create a new program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CREATE)")
    public ProgramResponse create(
            @Valid @RequestBody ProgramCreateRequest request,
            CurrentUser currentUser
    ) {
        return programService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update program", description = "Update an existing program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramResponse update(
            @PathVariable Long id,
            @Valid @RequestBody ProgramUpdateRequest request,
            CurrentUser currentUser
    ) {
        return programService.update(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete program", description = "Soft delete a program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DELETE)")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        programService.delete(id, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish program", description = "Publish a program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_ACTIVATE)")
    public ProgramResponse publish(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.publish(id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive program", description = "Archive a program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DEACTIVATE)")
    public ProgramResponse archive(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.archive(id, currentUser.userId());
    }
}
